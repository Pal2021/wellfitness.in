package com.wellfitness.features.diet.nutrients;

import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.util.*;

public final class OpenFoodFactsNutrients {
    private OpenFoodFactsNutrients() {}
    public static Map<Nutrient,NutrientValue> extract(JsonNode data, BigDecimal grams, String reference) {
        var fields=Map.of(Nutrient.VITAMIN_D,"vitamin-d",Nutrient.VITAMIN_B12,"vitamin-b12",Nutrient.VITAMIN_C,"vitamin-c",
                Nutrient.CALCIUM,"calcium",Nutrient.MAGNESIUM,"magnesium",Nutrient.IRON,"iron",Nutrient.ZINC,"zinc",
                Nutrient.POTASSIUM,"potassium",Nutrient.SODIUM,"sodium",Nutrient.FIBER,"fiber");
        Map<Nutrient,NutrientValue> result=new LinkedHashMap<>();
        fields.forEach((key,field) -> {
            var raw=data.path(field+"_100g");
            if (!raw.isNumber() || raw.decimalValue().signum()<0) return;
            var factor="mcg".equals(key.unit)?new BigDecimal("1000000"):"mg".equals(key.unit)?new BigDecimal("1000"):BigDecimal.ONE;
            var amount=raw.decimalValue().multiply(factor).multiply(grams).divide(new BigDecimal("100"));
            if (amount.compareTo(new BigDecimal("1000000"))>0) return;
            result.put(key,new NutrientValue(amount,key.unit,NutrientValue.Source.DATABASE,reference));
        });
        return NutrientValues.normalize(result);
    }
}
