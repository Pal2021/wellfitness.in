package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.common.time.UserDates;
import com.wellfitness.features.diet.*;
import com.wellfitness.features.exercise.ExerciseRepository;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.planning.PersonalizedPlanRepository;
import com.wellfitness.features.pr.PersonalRecordQueryService;
import com.wellfitness.features.profile.BodyMeasurementRepository;
import com.wellfitness.features.split.UserSplitRepository;
import com.wellfitness.features.workout.*;
import com.wellfitness.features.workout.history.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.*;

/** Explicit allowlisted read models: never serialize account entities, notes, tokens or raw plan JSON. */
@Service @RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
@Transactional(readOnly = true, timeout = 5)
class McpFitnessReadService {
    private final UserRepository users;
    private final UserDates dates;
    private final UserSplitRepository splits;
    private final ExerciseRepository exercises;
    private final WorkoutSessionRepository sessions;
    private final WorkoutSetRepository sets;
    private final HistoricalExercisePerformanceRepository historical;
    private final PersonalRecordQueryService records;
    private final ProgressiveOverloadService overload;
    private final MealEntryRepository meals;
    private final NutritionTargetRepository targets;
    private final BodyMeasurementRepository weights;
    private final PersonalizedPlanRepository plans;
    private final ObjectMapper mapper;
    private final com.wellfitness.features.diet.nutrients.NutrientInsightsService nutrientInsights;

    Map<String, Object> profile(UUID user) {
        var row = users.findById(user).orElseThrow(() -> new IllegalArgumentException("Account unavailable"));
        return map("goal", row.getGoal(), "experience", row.getExperience(), "height_cm", row.getHeightCm(),
                "training_days_per_week", row.getDaysPerWeek(), "preferred_weight_unit", row.getUnitsWeight(),
                "preferred_height_unit", row.getUnitsHeight(), "time_zone", UserDates.zoneOf(row).getId(),
                "local_date", dates.today(row));
    }

    Map<String, Object> plan(UUID user, McpInput input) {
        input.only("page", "limit");
        var split = splits.findByUserIdAndIsActiveTrue(user).orElse(null);
        if (split == null) return map("plan", null, "schedule", listPage(List.of(), input));
        var rows = new ArrayList<Map<String, Object>>();
        for (var day : split.getDays().stream().sorted(Comparator.comparing(d -> d.getDisplayOrder())).toList()) {
            if (Boolean.TRUE.equals(day.getIsRestDay()) || day.getExercises().isEmpty()) {
                rows.add(map("day", day.getDayOfWeek(), "label", day.getLabel(), "rest_day", day.getIsRestDay(), "exercise", null));
            } else for (var exercise : day.getExercises()) {
                if (!visible(user, exercise.getExerciseId())) continue;
                rows.add(map("day", day.getDayOfWeek(), "label", day.getLabel(), "rest_day", false,
                        "exercise_id", exercise.getExerciseId(), "exercise", exercise.getExerciseName(),
                        "sets", exercise.getDefaultSets(), "reps", exercise.getDefaultReps()));
            }
        }
        return map("plan", split.getName(), "schedule", listPage(rows, input));
    }

    Map<String, Object> workouts(UUID user, McpInput input) {
        input.only("start_date", "end_date", "page", "limit", "session_id");
        var range = range(user, input);
        var session = input.id("session_id", false);
        if (session != null) {
            var page = sets.findMcpSets(user, null, session, range.startTime(), range.endTime(), input.paging());
            return map("range", range(range), "sets", page(page.map(this::workoutSet), input));
        }
        var page = sessions.findMcpHistory(user, range.startTime(), range.endTime(), input.paging());
        return map("range", range(range), "sessions", page(page.map(row -> map("session_id", row.getId(),
                "label", row.getSplitDayLabel(), "started_at", row.getStartTime(), "ended_at", row.getEndTime(),
                "elapsed_seconds", row.getEndTime() == null ? null : Math.max(0, Math.min(10800,
                        Duration.between(row.getStartTime(), row.getEndTime()).getSeconds())),
                "volume_kg", row.getTotalVolumeKg())), input));
    }

    Map<String, Object> performance(UUID user, McpInput input) {
        input.only("exercise_id", "start_date", "end_date", "page", "limit", "historical_page", "include_undated");
        UUID id = input.id("exercise_id", true);
        Exercise exercise = ownedExercise(user, id);
        var range = range(user, input);
        var live = sets.findMcpSets(user, id, null, range.startTime(), range.endTime(), input.paging());
        var conventions = new HashSet<>(List.of(WeightConvention.forLoggedExercise(exercise.getEquipment(), false)));
        if ("BODYWEIGHT".equalsIgnoreCase(exercise.getEquipment())) conventions.add(WeightConvention.BODYWEIGHT);
        int historicPage = input.integer("historical_page", 0, 0, 399);
        var imported = historical.findMcpHistory(user, id, conventions, range.startTime(),
                range.endTime(), input.bool("include_undated", true), PageRequest.of(historicPage, input.limit()));
        var imports = imported.getContent().stream().filter(HistoricalPerformanceService::valid).map(row -> map(
                "performance_id", row.getId(), "original_name", row.getOriginalExerciseName(), "performed_at", row.getPerformedAt(),
                "date_status", row.getPerformedAt() == null ? "undated" : "dated", "source", "HISTORICAL",
                "weight_kg", row.getWeightKg(), "reps", row.getReps(), "bodyweight", row.isBodyweight(),
                "weight_convention", row.getWeightConvention())).toList();
        return map("exercise_id", id, "exercise", exercise.getName(), "range", range(range), "weight_unit", "kg",
                "workout_sets", page(live.map(this::workoutSet), input),
                "historical_performances", page(imports, historicPage, input.limit(), imported.hasNext()));
    }

    Map<String, Object> personalRecords(UUID user, McpInput input) {
        input.only("exercise_id", "start_date", "end_date", "page", "limit", "include_undated");
        UUID id = input.id("exercise_id", false);
        if (id != null) ownedExercise(user, id);
        // These are existing all-time bests, optionally filtered by achievement date, never invented period bests.
        var range = input.values().containsKey("start_date") || input.values().containsKey("end_date") ? range(user, input) : null;
        var visible = records.getAll(user).stream().filter(row -> row.exerciseId() == null || visible(user, row.exerciseId()))
                .filter(row -> id == null || id.equals(row.exerciseId()))
                .filter(row -> row.achievedAt() == null ? input.bool("include_undated", true)
                        : range == null || (!row.achievedAt().isBefore(range.startTime())
                            && row.achievedAt().isBefore(range.endTime())))
                .map(row -> map("exercise_id", row.exerciseId(), "exercise", row.exerciseName(), "weight_kg", row.weightKg(),
                        "reps", row.reps(), "estimated_1rm_kg", row.estimated1rm(), "achieved_at", row.achievedAt(),
                        "date_status", row.achievedAt() == null ? "undated" : "dated", "source", row.source(),
                        "weight_convention", row.weightConvention(), "bodyweight", row.bodyweight())).toList();
        return map("records", listPage(visible, input), "weight_unit", "kg", "date_filter", range == null ? null : range(range));
    }

    Map<String, Object> progression(UUID user, McpInput input) {
        input.only("exercise_id", "set_number", "current_weight_kg", "current_reps");
        UUID id = input.id("exercise_id", true);
        var exercise = ownedExercise(user, id);
        int set = input.integer("set_number", -1, 1, 100);
        int reps = input.integer("current_reps", -1, 1, 100);
        if (set < 1 || reps < 1) throw new IllegalArgumentException("set_number and current_reps are required");
        var weight = input.weight();
        var suggestion = overload.getSuggestion(user, id, set, weight, reps);
        return map("exercise_id", id, "weight_unit", "kg", "weight_convention",
                WeightConvention.forLoggedExercise(exercise.getEquipment(), weight.signum() == 0), "suggestion", suggestion);
    }

    Map<String, Object> diet(UUID user, McpInput input) {
        input.only("start_date", "end_date", "page", "limit", "include_nutrients");
        var range = range(user, input);
        var page = meals.findByUserIdAndLoggedDateBetween(user, range.start(), range.end(),
                PageRequest.of(input.page(), input.limit(), Sort.by(Sort.Order.desc("loggedDate"), Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
        var response = map("range", range(range), "meals", page(page.map(row -> map("entry_id", row.getId(), "date", row.getLoggedDate(),
                "meal", row.getMealType(), "food", row.getFoodName(), "serving", row.getServing(),
                "calories", row.getCalories(), "protein_g", row.getProteinGrams(), "carbs_g", row.getCarbsGrams(), "fat_g", row.getFatGrams(),
                "nutrition_source", row.getNutritionSource(), "nutrition_reference", row.getNutritionReference(),
                "nutrients",row.getNutrients(),
                "verification_basis", "VERIFIED_PRODUCT".equals(row.getNutritionSource()) ? "PRODUCT_DATABASE_MATCH" : "UNVERIFIED")), input),
                "range_totals", dietTotals(user, range), "current_daily_targets", nutritionTarget(user));
        if(input.bool("include_nutrients",false)) {
            if(java.time.temporal.ChronoUnit.DAYS.between(range.start(),range.end())>30)
                throw new IllegalArgumentException("Nutrient summaries support 1-31 days; macro-only history retains its existing range");
            response.put("nutrient_insights",nutrientInsights.compact(user,range.start(),range.end()));
        }
        return response;
    }

    Map<String, Object> bodyWeight(UUID user, McpInput input) {
        input.only("start_date", "end_date", "page", "limit");
        var range = range(user, input);
        var page = weights.findByUserIdAndWeightKgIsNotNullAndLoggedDateBetween(user, range.start(), range.end(),
                PageRequest.of(input.page(), input.limit(), Sort.by(Sort.Order.desc("loggedDate"), Sort.Order.desc("id"))));
        var first = weights.findFirstByUserIdAndWeightKgIsNotNullOrderByLoggedDateAsc(user).orElse(null);
        var latest = weights.findFirstByUserIdAndWeightKgIsNotNullOrderByLoggedDateDesc(user).orElse(null);
        return map("range", range(range), "weight_unit", "kg", "preferred_weight_unit", users.findById(user).orElseThrow().getUnitsWeight(),
                "starting_weight_kg", first == null ? null : first.getWeightKg(), "starting_date", first == null ? null : first.getLoggedDate(),
                "latest_weight_kg", latest == null ? null : latest.getWeightKg(), "latest_date", latest == null ? null : latest.getLoggedDate(),
                "target_weight_kg", targetWeight(user), "total_change_kg", first == null || latest == null ? null : latest.getWeightKg().subtract(first.getWeightKg()),
                "entries", page(page.map(row -> map("date", row.getLoggedDate(), "weight_kg", row.getWeightKg())), input));
    }

    Map<String, Object> summary(UUID user, McpInput input) {
        input.only("start_date", "end_date");
        var range = range(user, input);
        var workout = sessions.mcpSummary(user, range.startTime(), range.endTime()).get(0);
        var latest = weights.findFirstByUserIdAndWeightKgIsNotNullOrderByLoggedDateDesc(user).orElse(null);
        return map("range", range(range), "profile", profile(user), "workouts", map("completed_sessions", workout[0],
                "volume_kg", workout[1] == null ? BigDecimal.ZERO : workout[1]), "nutrition", dietTotals(user, range),
                "current_daily_targets", nutritionTarget(user), "latest_weight", latest == null ? null
                        : map("date", latest.getLoggedDate(), "weight_kg", latest.getWeightKg()), "target_weight_kg", targetWeight(user));
    }

    private Map<String, Object> workoutSet(WorkoutSetRepository.McpSet row) {
        boolean bodyweight = "BODYWEIGHT".equalsIgnoreCase(row.getEquipment()) && row.getWeightKg().signum() == 0;
        return map("set_id", row.getId(), "session_id", row.getSessionId(), "exercise_id", row.getExerciseId(), "exercise", row.getExerciseName(),
                "performed_at", row.getPerformedAt(), "set_number", row.getSetNumber(), "weight_kg", row.getWeightKg(),
                "reps", row.getReps(), "rpe", row.getRpe(), "source", "WORKOUT", "bodyweight", bodyweight,
                "weight_convention", WeightConvention.forLoggedExercise(row.getEquipment(), bodyweight));
    }
    private Map<String, Object> dietTotals(UUID user, McpInput.Range range) {
        var totals = meals.mcpTotals(user, range.start(), range.end()).get(0);
        return map("meal_count", totals[0], "calories", totals[1] == null ? 0 : totals[1], "protein_g", totals[2],
                "carbs_g", totals[3], "fat_g", totals[4], "entries_with_missing_macros", totals[5] == null ? 0 : totals[5]);
    }
    private Object nutritionTarget(UUID user) {
        return targets.findById(user).map(row -> map("calories", row.getCalories(), "protein_g", row.getProteinGrams(),
                "carbs_g", row.getCarbsGrams(), "fat_g", row.getFatGrams())).orElse(null);
    }
    private BigDecimal targetWeight(UUID user) {
        return plans.findByUserIdAndActiveTrue(user).map(plan -> {
            try {
                var value = mapper.readTree(plan.getPreferencesJson()).get("targetWeightKg");
                return value != null && value.isNumber() ? value.decimalValue() : null;
            } catch (com.fasterxml.jackson.core.JsonProcessingException e) { return null; }
        }).orElse(null);
    }
    private boolean visible(UUID user, UUID exercise) {
        return exercise != null && exercises.findById(exercise).filter(row -> row.getUserId() == null || user.equals(row.getUserId())).isPresent();
    }
    private Exercise ownedExercise(UUID user, UUID id) {
        return exercises.findById(id).filter(row -> row.getUserId() == null || user.equals(row.getUserId()))
                .orElseThrow(() -> new IllegalArgumentException("Exercise unavailable"));
    }
    private static Map<String, Object> range(McpInput.Range range) {
        return map("start_date", range.start(), "end_date", range.end(), "date_basis", "user_local", "time_zone", range.zone().getId());
    }

    private McpInput.Range range(UUID user, McpInput input) {
        var zone = dates.zone(user);
        return input.range(dates.today(zone), zone);
    }
    static Map<String, Object> map(Object... pairs) {
        var result = new LinkedHashMap<String, Object>();
        for (int i = 0; i < pairs.length; i += 2) result.put((String) pairs[i], pairs[i + 1]);
        return result;
    }
    private static Map<String, Object> listPage(List<?> items, McpInput input) {
        int offset = Math.min(input.page() * input.limit(), items.size());
        int end = Math.min(offset + input.limit(), items.size());
        return page(items.subList(offset, end), input.page(), input.limit(), end < items.size());
    }
    private static Map<String, Object> page(Slice<?> slice, McpInput input) {
        return page(slice.getContent(), input.page(), input.limit(), slice.hasNext());
    }
    private static Map<String, Object> page(List<?> items, int page, int limit, boolean more) {
        return map("items", items, "page", page, "limit", limit, "has_more", more,
                "next_page", more && page < 399 ? page + 1 : null, "narrow_range_required", more && page == 399);
    }
}
