package com.wellfitness.features.mcp;

import java.util.*;

/** Small explicit write surface: absolute values, no aggregate calorie increment and no arbitrary entity patching. */
final class McpWriteContracts {
    record Definition(String name, String description, String scope, Map<String, Object> properties, List<String> required) {}
    static List<Definition> definitions() {
        var request = Map.<String, Object>of("request_id", id());
        var meal = fields(request, Map.ofEntries(
                Map.entry("logged_date", Map.of("type", "string", "format", "date", "description", "Calendar date through today in your saved account time zone (UTC if unset).")),
                Map.entry("meal_type", Map.of("type", "string", "enum", List.of("BREAKFAST", "LUNCH", "DINNER", "SNACK"))),
                Map.entry("food_name", text(120)), Map.entry("serving", text(80)),
                Map.entry("calories", integer(0, 10000)), Map.entry("protein_grams", decimal(0, 1000)),
                Map.entry("carbs_grams", decimal(0, 1000)), Map.entry("fat_grams", decimal(0, 1000)),
                Map.entry("nutrition_source", Map.of("type", "string", "enum", List.of("ESTIMATED", "USER_PROVIDED", "VERIFIED_PRODUCT"))),
                Map.entry("barcode", Map.of("type", "string", "pattern", "^[0-9]{8,14}$")),
                Map.entry("grams", decimal(0.1, 5000)), Map.entry("nutrients", nutrientSchema())));
        String retry = " Required request_id is a UUID for this intent; reuse it unchanged on retries, never for a different action.";
        String nutrition = " Values are totals for the consumed serving, not per-100g. Use ESTIMATED for model estimates, USER_PROVIDED for supplied numbers. VERIFIED_PRODUCT requires barcode and grams; server fetches product nutrition and rejects supplied nutrient overrides. Optional nutrients map stores consumed-serving micronutrients with amount/unit/source/reference. Omit unknown values or use amount:null, never invent zeros. Unverified micronutrient sources may only be AI_ESTIMATED, USER_PROVIDED or UNKNOWN; DATABASE values require server product lookup. Use update_meal_entry to enrich the same entry, never add a second meal. Missing macros remain unknown. Do not add daily totals on top of individual meals.";
        var mealRequired = List.of("request_id", "logged_date", "meal_type", "nutrition_source");
        var exercise = fields(request, Map.of("name", text(100), "muscle_group", text(50), "equipment", text(50),
                "difficulty", Map.of("type", "string", "enum", List.of("BEGINNER", "INTERMEDIATE", "ADVANCED")),
                "is_compound", Map.of("type", "boolean")));
        var sets = fields(request, Map.of("session_id", id(), "exercise_id", id(), "set_number", integer(1, 100),
                "weight_kg", decimal(0, 1000, 0.01), "reps", integer(1, 100), "rpe", integer(1, 10)));
        return List.of(
                new Definition("add_meal_entry", "Log one consumed food in your diary; returns entry_id for corrections." + nutrition + retry,
                        "nutrition:write", meal, mealRequired),
                new Definition("update_meal_entry", "Replace your existing meal's nutrition and details by entry_id, rather than adding calories again. Confirm corrections with the user." + nutrition + retry,
                        "nutrition:write", fields(meal, Map.of("entry_id", id())), append(mealRequired, "entry_id")),
                new Definition("update_nutrition_targets", "Set absolute daily calorie/macro goals. Only supplied fields change; omitted existing targets are preserved. At least one field is required. Confirm changed goals." + retry,
                        "nutrition:write", fields(request, Map.of("calories", integer(1, 10000), "protein_grams", decimal(0.1, 1000),
                                "carbs_grams", decimal(0.1, 1000), "fat_grams", decimal(0.1, 1000))), List.of("request_id")),
                new Definition("create_exercise", "Create an exercise in your private library, not the shared catalogue. Search logging context first to avoid duplicates." + retry,
                        "workouts:write", exercise, List.of("request_id", "name", "muscle_group", "equipment", "difficulty")),
                new Definition("update_exercise", "Update name, muscle group, difficulty or compound flag of your private exercise. Shared exercises and equipment convention changes are forbidden. Confirm corrections." + retry,
                        "workouts:write", fields(request, Map.of("exercise_id", id(), "name", text(100), "muscle_group", text(50),
                                "difficulty", Map.of("type", "string", "enum", List.of("BEGINNER", "INTERMEDIATE", "ADVANCED")),
                                "is_compound", Map.of("type", "boolean"))), List.of("request_id", "exercise_id")),
                new Definition("log_workout_set", "Log one set in your existing active workout. Use actual IDs from get_workout_logging_context and the exercise's existing load convention. A session/exercise/set-number slot cannot be added twice." + retry,
                        "workouts:write", sets, List.of("request_id", "session_id", "exercise_id", "set_number", "weight_kg", "reps")),
                new Definition("update_workout_set", "Correct absolute weight/reps/RPE of your existing set, including a completed session. Does not create another set or alter its exercise/date. Recalculates affected volume and PR. Confirm corrections." + retry,
                        "workouts:write", fields(request, Map.of("set_id", id(), "weight_kg", decimal(0, 1000, 0.01),
                                "reps", integer(1, 100), "rpe", integer(1, 10))), List.of("request_id", "set_id", "weight_kg", "reps")));
    }
    static Map<String, Object> id() { return Map.of("type", "string", "format", "uuid"); }
    static Map<String,Object> nutrientSchema() {
        var value = Map.<String,Object>of("type","object","properties",Map.of(
                "amount",Map.of("type",List.of("number","null"),"minimum",0,"maximum",1000000),
                "unit",Map.of("type","string","enum",List.of("g","mg","mcg")),
                "source",Map.of("type","string","enum",List.of("AI_ESTIMATED","USER_PROVIDED","UNKNOWN")),
                "reference",Map.of("type","string","maxLength",240)),"required",List.of("amount","unit"),"additionalProperties",false);
        var properties=new LinkedHashMap<String,Object>();
        for(var key:com.wellfitness.features.diet.nutrients.Nutrient.values()) properties.put(key.name(),value);
        return Map.of("type","object","properties",properties,"additionalProperties",false);
    }
    static Map<String, Object> text(int max) { return Map.of("type", "string", "minLength", 1, "maxLength", max); }
    static Map<String, Object> integer(int min, int max) { return Map.of("type", "integer", "minimum", min, "maximum", max); }
    // Nutrition precision is checked with BigDecimal in McpWriteInput, avoiding floating-point schema modulo.
    static Map<String, Object> decimal(double min, int max) {
        return Map.of("type", "number", "minimum", min, "maximum", max,
                "description", "At most one decimal place; precision is validated by the server.");
    }
    static Map<String, Object> decimal(double min, int max, double step) {
        return Map.of("type", "number", "minimum", min, "maximum", max, "multipleOf", step);
    }
    @SafeVarargs static Map<String, Object> fields(Map<String, Object>... maps) {
        var result = new LinkedHashMap<String, Object>();
        for (var map : maps) result.putAll(map);
        return result;
    }
    static List<String> append(List<String> list, String key) {
        var result = new ArrayList<>(list); result.add(key); return result;
    }
}
