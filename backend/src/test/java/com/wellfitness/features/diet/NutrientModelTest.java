package com.wellfitness.features.diet;

import com.wellfitness.features.diet.nutrients.*;
import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class NutrientModelTest {
    @Test void normalizesUnitsWithoutTurningUnknownIntoZero() {
        var values = NutrientValues.normalize(Map.of(
                Nutrient.VITAMIN_B12, new NutrientValue(new BigDecimal("0.0024"), "mg", NutrientValue.Source.DATABASE, "FDC"),
                Nutrient.SODIUM, new NutrientValue(BigDecimal.ZERO, "g", NutrientValue.Source.PRODUCT_LABEL, null),
                Nutrient.IRON, new NutrientValue(null, "mg", null, null)));
        assertThat(values.get(Nutrient.VITAMIN_B12).amount()).isEqualByComparingTo("2.4");
        assertThat(values.get(Nutrient.SODIUM).amount()).isZero();
        assertThat(values.get(Nutrient.IRON).amount()).isNull();
        assertThat(values).doesNotContainKey(Nutrient.MAGNESIUM);
        assertThat(NutrientValues.scale(values, new BigDecimal("2.5")).get(Nutrient.VITAMIN_B12).amount()).isEqualByComparingTo("6");
        var converter = new NutrientConverter();
        assertThat(converter.convertToEntityAttribute(converter.convertToDatabaseColumn(values))).isEqualTo(values);
        assertThat(converter.convertToEntityAttribute(null)).isEmpty();
        assertThat(NutrientValues.normalize(Map.of(Nutrient.VITAMIN_B12,
                new NutrientValue(new BigDecimal("3.6000000"),"mcg",NutrientValue.Source.DATABASE,null))).get(Nutrient.VITAMIN_B12).amount()).isEqualByComparingTo("3.6");
    }
    @Test void rejectsInvalidUnitsNegativeAndOversizedValues() {
        for (var value : new NutrientValue[]{
                new NutrientValue(BigDecimal.ONE, "IU", null, null),
                new NutrientValue(new BigDecimal("-1"), "mg", null, null),
                new NutrientValue(new BigDecimal("1000001"), "mg", null, null)})
            assertThatThrownBy(() -> NutrientValues.normalize(Map.of(Nutrient.IRON, value))).isInstanceOf(IllegalArgumentException.class);
    }
}
