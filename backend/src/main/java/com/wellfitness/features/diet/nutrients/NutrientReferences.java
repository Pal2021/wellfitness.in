package com.wellfitness.features.diet.nutrients;

import java.math.BigDecimal;
import java.util.*;

/** Versioned adult tracking references, not a diagnosis or a medical nutrition prescription. */
public final class NutrientReferences {
    public static final String VERSION = "ICMR2020-NASEM2011-WHO2023-v1";
    public record Target(BigDecimal amount, String kind, BigDecimal upperLimit, String upperLimitSource, String source, boolean manual) {}
    private NutrientReferences() {}
    public static Map<Nutrient, Target> targets(NutrientPreferences preferences) {
        Map<Nutrient, Target> result = new LinkedHashMap<>();
        if (!eligible(preferences)) return result;
        int age = preferences.getAge();
        boolean male = "MALE".equals(preferences.getReferenceSex());
        boolean india = "ICMR_IN".equals(preferences.getReferenceStandard());
        String source = india ? "ICMR-NIN RDA 2020, adult reference (brief_note.pdf tables 3-4)" : "NASEM DRI adult RDA/AI (1997-2019; vitamin D/calcium 2011)";
        put(result, Nutrient.VITAMIN_D, age > 70 && !india ? 20 : 15, "RDA", 100, source);
        put(result, Nutrient.VITAMIN_B12, india ? 2.2 : 2.4, "RDA", null, source);
        put(result, Nutrient.VITAMIN_C, india ? (male ? 80 : 65) : (male ? 90 : 75), "RDA", 2000, source);
        put(result, Nutrient.CALCIUM, !india && (age > 70 || !male && age > 50) ? 1200 : 1000, "RDA", age > 50 ? 2000 : 2500, source);
        put(result, Nutrient.MAGNESIUM, india ? (male ? 440 : 370) : male ? (age > 30 ? 420 : 400) : (age > 30 ? 320 : 310), "RDA", null, source);
        put(result, Nutrient.IRON, india ? (male ? 19 : 29) : (male || age > 50 ? 8 : 18), "RDA", 45, source);
        put(result, Nutrient.ZINC, india ? (male ? 17 : 13) : (male ? 11 : 8), "RDA", 40, source);
        put(result, Nutrient.POTASSIUM, india ? 3510 : (male ? 3400 : 2600), india ? "MINIMUM" : "AI", null,
                india ? "WHO potassium guideline 2012" : "NASEM potassium AI 2019");
        put(result, Nutrient.SODIUM, 2000, "LIMIT", null, "WHO sodium guideline 2012 (less than 2000 mg/day)");
        put(result, Nutrient.FIBER, india ? 25 : (male ? (age > 50 ? 30 : 38) : (age > 50 ? 21 : 25)), india ? "MINIMUM" : "AI", null,
                india ? "WHO carbohydrate guideline 2023, food fiber minimum" : "NASEM fiber AI 2005");
        NutrientValues.normalize(preferences.getOverrides()).forEach((key, value) -> {
            if (value.amount() == null) return;
            Target reference = result.get(key);
            if (value.amount().signum() <= 0 || reference.upperLimit() != null && value.amount().compareTo(reference.upperLimit()) > 0
                    || key == Nutrient.SODIUM && value.amount().compareTo(reference.amount()) > 0)
                throw new IllegalArgumentException("Manual targets must be positive and must not exceed applicable upper limits");
            result.put(key, new Target(value.amount(), key == Nutrient.SODIUM ? "LIMIT" : "USER_TARGET", reference.upperLimit(),
                    reference.upperLimitSource(), "User tracking override; reference: " + reference.source(), true));
        });
        return result;
    }
    public static boolean eligible(NutrientPreferences p) {
        return p != null && p.getAge() != null && p.getAge() >= 19 && p.getAge() <= 100
                && ("MALE".equals(p.getReferenceSex()) || "FEMALE".equals(p.getReferenceSex()))
                && "NONE_REPORTED".equals(p.getLifeStage())
                && ("NASEM_US".equals(p.getReferenceStandard()) || "ICMR_IN".equals(p.getReferenceStandard()) && p.getAge() <= 59);
    }
    private static void put(Map<Nutrient, Target> values, Nutrient key, double amount, String kind, Integer upper, String source) {
        values.put(key, new Target(BigDecimal.valueOf(amount), kind, upper == null ? null : BigDecimal.valueOf(upper),
                upper == null ? null : "NASEM adult food + supplement UL; not a goal (NIH ODS)", source, false));
    }
}
