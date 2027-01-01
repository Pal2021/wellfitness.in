package com.wellfitness.features.mcp;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

record McpWriteInput(McpInput input) {
    boolean has(String key) { return input.values().containsKey(key); }
    String text(String key, int max, boolean required) {
        Object value = input.values().get(key);
        if (value == null && !required) return null;
        if (!(value instanceof String text) || text.isBlank() || text.length() > max
                || text.chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException(key + " must be nonblank text up to " + max + " characters");
        return text.trim();
    }
    String choice(String key, String... allowed) {
        String value = text(key, 50, true);
        if (!List.of(allowed).contains(value)) throw new IllegalArgumentException(key + " has an unsupported value");
        return value;
    }
    Integer integer(String key, int min, int max) {
        return has(key) ? input.integer(key, min, min, max) : null;
    }
    BigDecimal decimal(String key, String min, String max, int scale) {
        if (!has(key)) return null;
        if (!(input.values().get(key) instanceof Number number)) throw new IllegalArgumentException(key + " must be numeric");
        try {
            var value = new BigDecimal(number.toString());
            if (value.compareTo(new BigDecimal(min)) < 0 || value.compareTo(new BigDecimal(max)) > 0
                    || value.stripTrailingZeros().scale() > scale) throw new NumberFormatException();
            return value;
        } catch (NumberFormatException e) { throw new IllegalArgumentException(key + " is outside its range or precision"); }
    }
    LocalDate date(LocalDate today) {
        String text = text("logged_date", 10, true);
        try {
            if (!text.matches("\\d{4}-\\d{2}-\\d{2}")) throw new IllegalArgumentException();
            var date = LocalDate.parse(text);
            if (date.isBefore(LocalDate.of(1900, 1, 1)) || date.isAfter(today)) throw new IllegalArgumentException();
            return date;
        } catch (RuntimeException e) { throw new IllegalArgumentException("logged_date must be YYYY-MM-DD from 1900 through today in your account time zone"); }
    }
}
