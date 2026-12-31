package com.wellfitness.features.diet.nutrients;

import java.math.*;
import java.util.*;

public final class NutrientValues {
    private NutrientValues() {}
    public static Map<Nutrient, NutrientValue> normalize(Map<Nutrient, NutrientValue> input) {
        if (input == null) return new LinkedHashMap<>();
        if (input.size() > Nutrient.values().length) throw new IllegalArgumentException("Too many nutrients");
        Map<Nutrient, NutrientValue> result = new LinkedHashMap<>();
        input.forEach((key, value) -> {
            if (key == null || value == null) throw new IllegalArgumentException("Use an amount of null for unknown nutrition");
            var amount = value.amount();
            if (amount != null) {
                String unit = value.unit() == null ? key.unit : value.unit().replace("µg", "mcg").replace("μg", "mcg");
                BigDecimal grams = switch (unit) {
                    case "g" -> BigDecimal.ONE;
                    case "mg" -> new BigDecimal("0.001");
                    case "mcg" -> new BigDecimal("0.000001");
                    default -> throw new IllegalArgumentException("Use g, mg or mcg; IU is not a mass unit");
                };
                BigDecimal factor = switch (key.unit) {
                    case "g" -> BigDecimal.ONE; case "mg" -> new BigDecimal("1000"); default -> new BigDecimal("1000000");
                };
                amount = amount.multiply(grams).multiply(factor);
                if (amount.signum() < 0 || amount.compareTo(new BigDecimal("1000000")) > 0 || amount.stripTrailingZeros().scale() > 12)
                    throw new IllegalArgumentException("Nutrient amount is outside the supported range");
                amount = amount.setScale(6, RoundingMode.HALF_UP).stripTrailingZeros();
            }
            String reference = value.reference();
            if (reference != null && (reference.length() > 240 || reference.chars().anyMatch(c -> c < 32)))
                throw new IllegalArgumentException("Invalid nutrient reference");
            result.put(key, new NutrientValue(amount, key.unit,
                    amount == null ? NutrientValue.Source.UNKNOWN : Objects.requireNonNullElse(value.source(), NutrientValue.Source.UNKNOWN), reference));
        });
        return result;
    }
    public static Map<Nutrient, NutrientValue> scale(Map<Nutrient, NutrientValue> input, BigDecimal factor) {
        if (factor == null || factor.signum() <= 0) throw new IllegalArgumentException("Quantity must be positive");
        Map<Nutrient, NutrientValue> result = new LinkedHashMap<>();
        normalize(input).forEach((key, value) -> result.put(key, new NutrientValue(
                value.amount() == null ? null : value.amount().multiply(factor), key.unit, value.source(), value.reference())));
        return normalize(result);
    }
}
