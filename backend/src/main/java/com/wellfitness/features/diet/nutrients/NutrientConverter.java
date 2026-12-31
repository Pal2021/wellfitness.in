package com.wellfitness.features.diet.nutrients;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.*;

@Converter
public class NutrientConverter implements AttributeConverter<Map<Nutrient, NutrientValue>, String> {
    private static final ObjectMapper JSON = new ObjectMapper();
    public String convertToDatabaseColumn(Map<Nutrient, NutrientValue> values) {
        if (values == null || values.isEmpty()) return null;
        try { return JSON.writeValueAsString(NutrientValues.normalize(values)); }
        catch (Exception e) { throw new IllegalArgumentException("Invalid nutrient values", e); }
    }
    public Map<Nutrient, NutrientValue> convertToEntityAttribute(String value) {
        if (value == null || value.isBlank()) return new LinkedHashMap<>();
        try { return JSON.readValue(value, new TypeReference<LinkedHashMap<Nutrient, NutrientValue>>() {}); }
        catch (Exception e) { throw new IllegalStateException("Stored nutrient values could not be read", e); }
    }
}
