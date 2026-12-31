package com.wellfitness.features.diet.dto;

import java.math.BigDecimal;

public record NutritionValues(Integer calories, BigDecimal proteinGrams, BigDecimal carbsGrams, BigDecimal fatGrams,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_EMPTY)
        java.util.Map<com.wellfitness.features.diet.nutrients.Nutrient, com.wellfitness.features.diet.nutrients.NutrientValue> nutrients) {
    public NutritionValues(Integer calories, BigDecimal protein, BigDecimal carbs, BigDecimal fat) {
        this(calories, protein, carbs, fat, java.util.Map.of());
    }
}
