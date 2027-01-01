package com.wellfitness.features.mcp;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.common.time.UserDates;
import com.wellfitness.features.diet.*;
import com.wellfitness.features.diet.dto.*;
import com.wellfitness.features.diet.entity.MealEntry;
import com.wellfitness.features.exercise.*;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.workout.*;
import com.wellfitness.features.workout.dto.request.LogSetRequest;
import com.wellfitness.features.workout.entity.WorkoutSet;
import com.wellfitness.features.workout.history.WeightConvention;
import jakarta.persistence.*;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import static com.wellfitness.features.mcp.McpFitnessReadService.map;

@Service @RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
class McpFitnessWriteService {
    private final EntityManager entities;
    private final McpWriteReceiptRepository receipts;
    private final ObjectMapper mapper;
    private final Validator validator;
    private final DietService diet;
    private final MealEntryRepository meals;
    private final NutritionTargetRepository targets;
    private final ExerciseService exerciseService;
    private final ExerciseRepository exercises;
    private final WorkoutService workouts;
    private final WorkoutSetRepository sets;
    private final McpProductNutrition products;
    private final UserDates dates;

    @Transactional(timeout = 15)
    public Map<String, Object> execute(UUID user, String tool, McpInput input) {
        var definition = McpWriteContracts.definitions().stream().filter(d -> d.name().equals(tool)).findFirst().orElseThrow();
        if (!definition.properties().keySet().containsAll(input.values().keySet())
                || !input.values().keySet().containsAll(definition.required()))
            throw new IllegalArgumentException("Unknown or missing required argument");
        UUID key = input.id("request_id", true);
        // A database lock, not a JVM lock: retries from multiple instances serialize with the receipt and mutation.
        if (entities.find(User.class, user, LockModeType.PESSIMISTIC_WRITE) == null)
            throw new IllegalArgumentException("Account unavailable");
        String hash = hash(tool, input.values());
        var receipt = receipts.findByUserIdAndRequestKey(user, key).orElse(null);
        if (receipt != null) {
            if (!hash.equals(receipt.getRequestHash())) throw new IllegalArgumentException("request_id already belongs to different arguments; use the original request or a new ID for a new intent");
            try { return mapper.readValue(receipt.getResultJson(), new TypeReference<>() {}); }
            catch (Exception e) { throw new IllegalStateException("Stored write result unavailable"); }
        }
        var value = new McpWriteInput(input);
        Map<String, Object> result = switch (tool) {
            case "add_meal_entry", "update_meal_entry" -> meal(user, value, tool.startsWith("update_"));
            case "update_nutrition_targets" -> target(user, value);
            case "create_exercise", "update_exercise" -> exercise(user, value, tool.startsWith("update_"));
            case "log_workout_set" -> logSet(user, value);
            case "update_workout_set" -> updateSet(user, value);
            default -> throw new IllegalArgumentException("Unsupported write");
        };
        receipt = new McpWriteReceipt(); receipt.setUserId(user); receipt.setRequestKey(key); receipt.setRequestHash(hash);
        try { receipt.setResultJson(mapper.writeValueAsString(result)); }
        catch (Exception e) { throw new IllegalStateException("Write result unavailable"); }
        receipts.saveAndFlush(receipt); // Any persistence failure rolls back BOTH the write and its receipt.
        // Use identical JSON number/date representations for the first response and every replay.
        try { return mapper.readValue(receipt.getResultJson(), new TypeReference<>() {}); }
        catch (Exception e) { throw new IllegalStateException("Write result unavailable"); }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> context(UUID user, McpInput input) {
        input.only("page", "limit", "search");
        var page = exercises.findMcpVisible(user, new McpWriteInput(input).text("search", 100, false), input.paging());
        var active = workouts.getActiveSession(user);
        var activeSets = active == null ? null : sets.findBySessionIdOrderBySetNumberAscIdAsc(active.getId(), input.paging());
        return map("active_session_id", active == null ? null : active.getId(), "session_status", active == null ? null : active.getStatus(),
                "exercises", page.getContent().stream().map(this::exerciseData).toList(), "page", input.page(), "has_more_exercises", page.hasNext(),
                "active_sets", activeSets == null ? List.of() : activeSets.getContent().stream()
                        .filter(s -> visible(user, s.getExerciseId())).map(this::setData).toList(),
                "has_more_sets", activeSets != null && activeSets.hasNext());
    }

    private Map<String, Object> meal(UUID user, McpWriteInput v, boolean update) {
        UUID entry = update ? v.input().id("entry_id", true) : null;
        if (update && meals.findByIdAndUserId(entry, user).isEmpty())
            throw new com.wellfitness.common.exception.ResourceNotFoundException("Meal entry not found");
        var date = v.date(dates.today(user));
        var type = MealType.valueOf(v.choice("meal_type", "BREAKFAST", "LUNCH", "DINNER", "SNACK"));
        String source = v.choice("nutrition_source", "ESTIMATED", "USER_PROVIDED", "VERIFIED_PRODUCT");
        String reference = null;
        java.util.Map<com.wellfitness.features.diet.nutrients.Nutrient,com.wellfitness.features.diet.nutrients.NutrientValue> nutrients = null;
        MealEntryRequest request;
        if ("VERIFIED_PRODUCT".equals(source)) {
            if (List.of("food_name", "serving", "calories", "protein_grams", "carbs_grams", "fat_grams", "nutrients").stream().anyMatch(v::has))
                throw new IllegalArgumentException("Verified product nutrition cannot be overridden; use barcode and grams only");
            var grams = v.decimal("grams", "0.1", "5000", 1);
            if (grams == null) throw new IllegalArgumentException("grams is required for verified products");
            var product = products.lookup(v.text("barcode", 14, true), grams);
            request = new MealEntryRequest(date, type, product.name(), grams.stripTrailingZeros().toPlainString() + " g",
                    product.calories(), product.protein(), product.carbs(), product.fat(), null);
            reference = product.reference();
            nutrients = product.nutrients();
        } else {
            if (v.has("barcode") || v.has("grams")) throw new IllegalArgumentException("barcode/grams require VERIFIED_PRODUCT");
            request = new MealEntryRequest(date, type, v.text("food_name", 120, true), v.text("serving", 80, false),
                    v.integer("calories", 0, 10000), v.decimal("protein_grams", "0", "1000", 1),
                    v.decimal("carbs_grams", "0", "1000", 1), v.decimal("fat_grams", "0", "1000", 1), null);
            if (v.has("nutrients")) {
                var raw = v.input().values().get("nutrients");
                if (!(raw instanceof Map<?,?> map) || map.size()>10) throw new IllegalArgumentException("nutrients must be an allowlisted object");
                for (var item:map.values()) {
                    if (!(item instanceof Map<?,?> fields) || !Set.of("amount","unit","source","reference").containsAll(fields.keySet()))
                        throw new IllegalArgumentException("Unknown nutrient field");
                    if (!fields.containsKey("amount") || !(fields.get("unit") instanceof String unit) || !Set.of("g","mg","mcg").contains(unit)
                            || fields.get("amount")!=null && !(fields.get("amount") instanceof Number))
                        throw new IllegalArgumentException("Nutrients need a numeric or null amount and g/mg/mcg unit");
                }
                nutrients = mapper.convertValue(raw,new TypeReference<>() {});
                var normalized = new java.util.LinkedHashMap<com.wellfitness.features.diet.nutrients.Nutrient,com.wellfitness.features.diet.nutrients.NutrientValue>();
                for(var item:nutrients.entrySet()) {
                    var value=item.getValue();
                    if(value==null) throw new IllegalArgumentException("Use amount:null for unknown nutrients");
                    var provenance=value.source()==null ? ("ESTIMATED".equals(source) ? com.wellfitness.features.diet.nutrients.NutrientValue.Source.AI_ESTIMATED : com.wellfitness.features.diet.nutrients.NutrientValue.Source.USER_PROVIDED) : value.source();
                    if(provenance==com.wellfitness.features.diet.nutrients.NutrientValue.Source.DATABASE || provenance==com.wellfitness.features.diet.nutrients.NutrientValue.Source.PRODUCT_LABEL)
                        throw new IllegalArgumentException("Unverified nutrient values cannot claim database/label verification");
                    normalized.put(item.getKey(),new com.wellfitness.features.diet.nutrients.NutrientValue(value.amount(),value.unit(),provenance,value.reference()));
                }
                nutrients=com.wellfitness.features.diet.nutrients.NutrientValues.normalize(normalized);
            }
        }
        request = new MealEntryRequest(request.loggedDate(),request.mealType(),request.foodName(),request.serving(),request.calories(),
                request.proteinGrams(),request.carbsGrams(),request.fatGrams(),request.remarks(),nutrients);
        validate(request);
        var response = update ? diet.updateEntry(user, entry, request) : diet.addEntry(user, request);
        var row = meals.findByIdAndUserId(response.id(), user).orElseThrow();
        row.setNutritionSource(source); row.setNutritionReference(reference);
        var totals = diet.getDay(user, date).totals();
        return map("entry_id", row.getId(), "date", date, "food", row.getFoodName(), "calories", row.getCalories(),
                "protein_g", row.getProteinGrams(), "carbs_g", row.getCarbsGrams(), "fat_g", row.getFatGrams(),
                "nutrition_source", source, "nutrition_reference", reference,
                "nutrients",row.getNutrients(),
                "verification_basis", reference == null ? "UNVERIFIED" : "PRODUCT_DATABASE_MATCH",
                "daily_totals", totals);
    }

    private Map<String, Object> target(UUID user, McpWriteInput v) {
        if (!List.of("calories", "protein_grams", "carbs_grams", "fat_grams").stream().anyMatch(v::has))
            throw new IllegalArgumentException("Supply at least one target");
        var old = targets.findById(user).orElse(null);
        var request = new NutritionTargetRequest(v.has("calories") ? v.integer("calories", 1, 10000) : old == null ? null : old.getCalories(),
                v.has("protein_grams") ? v.decimal("protein_grams", "0.1", "1000", 1) : old == null ? null : old.getProteinGrams(),
                v.has("carbs_grams") ? v.decimal("carbs_grams", "0.1", "1000", 1) : old == null ? null : old.getCarbsGrams(),
                v.has("fat_grams") ? v.decimal("fat_grams", "0.1", "1000", 1) : old == null ? null : old.getFatGrams());
        validate(request);
        return map("daily_targets", diet.saveTargets(user, request));
    }

    private Map<String, Object> exercise(UUID user, McpWriteInput v, boolean update) {
        String name = v.text("name", 100, !update);
        UUID id = update ? v.input().id("exercise_id", true) : null;
        if (update && exercises.findById(id).filter(e -> user.equals(e.getUserId())).isEmpty())
            throw new com.wellfitness.common.exception.ResourceNotFoundException("Exercise not found");
        if (name != null && exercises.mcpNameExists(user, name, id))
            throw new IllegalArgumentException("An exercise with this name is already visible; use its existing ID");
        String muscle = v.text("muscle_group", 50, !update);
        String difficulty = v.has("difficulty") ? v.choice("difficulty", "BEGINNER", "INTERMEDIATE", "ADVANCED") : null;
        Boolean compound = v.has("is_compound") ? v.input().bool("is_compound", false) : null;
        Exercise row;
        if (update) {
            if (name == null && muscle == null && difficulty == null && compound == null) throw new IllegalArgumentException("Supply an exercise field to update");
            row = exerciseService.updateOwnExercise(user, id, name, muscle, difficulty, compound);
        } else {
            String equipment = v.choice("equipment", "DUMBBELL", "BARBELL", "MACHINE", "CABLE", "BODYWEIGHT", "OTHER");
            row = exerciseService.saveExercise(Exercise.builder().name(name).muscleGroup(muscle).equipment(equipment)
                    .difficulty(difficulty).isCompound(Boolean.TRUE.equals(compound)).build(), user);
        }
        return exerciseData(row);
    }

    private Map<String, Object> logSet(UUID user, McpWriteInput v) {
        UUID exercise = v.input().id("exercise_id", true);
        if (!visible(user, exercise)) throw new com.wellfitness.common.exception.ResourceNotFoundException("Exercise not found");
        var request = LogSetRequest.builder().exerciseId(exercise).setNumber(v.integer("set_number", 1, 100))
                .weightKg(v.decimal("weight_kg", "0", "1000", 2)).reps(v.integer("reps", 1, 100)).rpe(v.integer("rpe", 1, 10)).build();
        validate(request);
        validateLoad(request.getWeightKg(), request.getReps());
        var result = workouts.logSet(user, v.input().id("session_id", true), request);
        return setData(sets.findById(result.getSetId()).orElseThrow());
    }
    private Map<String, Object> updateSet(UUID user, McpWriteInput v) {
        var weight = v.decimal("weight_kg", "0", "1000", 2);
        var reps = v.integer("reps", 1, 100);
        validateLoad(weight, reps);
        return setData(workouts.updateSet(user, v.input().id("set_id", true), weight, reps, v.integer("rpe", 1, 10), v.has("rpe")));
    }
    private boolean visible(UUID user, UUID id) {
        return exercises.findById(id).filter(e -> e.getUserId() == null || user.equals(e.getUserId())).isPresent();
    }
    private Map<String, Object> exerciseData(Exercise e) {
        return map("exercise_id", e.getId(), "name", e.getName(), "muscle_group", e.getMuscleGroup(), "equipment", e.getEquipment(),
                "difficulty", e.getDifficulty(), "is_compound", e.getIsCompound());
    }
    private Map<String, Object> setData(WorkoutSet s) {
        var exercise = exercises.findById(s.getExerciseId()).orElseThrow();
        return map("set_id", s.getId(), "session_id", s.getSession().getId(), "exercise_id", s.getExerciseId(),
                "set_number", s.getSetNumber(), "weight_kg", s.getWeightKg(), "reps", s.getReps(), "rpe", s.getRpe(),
                "weight_convention", WeightConvention.forLoggedExercise(exercise.getEquipment(), s.getWeightKg().signum() == 0),
                "is_pr", s.getIsPr(), "session_volume_kg", s.getSession().getTotalVolumeKg());
    }
    private void validate(Object value) {
        if (!validator.validate(value).isEmpty()) throw new IllegalArgumentException("Missing or invalid nutrition/workout values");
    }
    private void validateLoad(java.math.BigDecimal weight, Integer reps) {
        if (weight == null || reps == null) throw new IllegalArgumentException("weight_kg and reps are required");
        var estimate = com.wellfitness.features.workout.history.HistoricalPerformanceService.estimated1rm(weight, reps);
        if (estimate != null && estimate.compareTo(new java.math.BigDecimal("9999.99")) > 0)
            throw new IllegalArgumentException("Load/repetition combination exceeds the supported personal-record range");
    }
    private String hash(String tool, Map<String, Object> arguments) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(
                    (tool + "\n" + mapper.writeValueAsString(canonical(arguments))).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalArgumentException("Invalid arguments"); }
    }
    private Object canonical(Object value) {
        if(value instanceof Map<?,?> map) {
            var sorted=new TreeMap<String,Object>(); map.forEach((key,item)->sorted.put(key.toString(),canonical(item))); return sorted;
        }
        if(value instanceof List<?> list) return list.stream().map(this::canonical).toList();
        return value;
    }
}
