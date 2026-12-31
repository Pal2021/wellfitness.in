package com.wellfitness.features.diet.nutrients;

import java.math.BigDecimal;

public record NutrientValue(BigDecimal amount, String unit, Source source, String reference) {
    public enum Source { DATABASE, PRODUCT_LABEL, AI_ESTIMATED, USER_PROVIDED, UNKNOWN }
}
