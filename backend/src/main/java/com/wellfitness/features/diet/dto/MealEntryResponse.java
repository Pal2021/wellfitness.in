package com.wellfitness.features.diet.dto;

import com.wellfitness.features.diet.MealType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record MealEntryResponse(
        UUID id,
        LocalDate loggedDate,
        MealType mealType,
        String foodName,
        String serving,
        Integer calories,
        BigDecimal proteinGrams,
        BigDecimal carbsGrams,
        BigDecimal fatGrams,
        String remarks,
        java.util.Map<com.wellfitness.features.diet.nutrients.Nutrient, com.wellfitness.features.diet.nutrients.NutrientValue> nutrients
) {
    public MealEntryResponse(UUID id, LocalDate date, MealType type, String name, String serving, Integer calories,
                             BigDecimal protein, BigDecimal carbs, BigDecimal fat, String remarks) {
        this(id, date, type, name, serving, calories, protein, carbs, fat, remarks, java.util.Map.of());
    }
}
