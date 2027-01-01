package com.wellfitness.features.mcp;

import org.springframework.data.domain.PageRequest;
import java.math.BigDecimal;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

/** Strict limits are repeated here rather than trusting a client's JSON Schema validation. */
record McpInput(Map<String, Object> values) {
    McpInput {
        if (values != null && values.values().stream().anyMatch(Objects::isNull))
            throw new IllegalArgumentException("Arguments must not be null");
        values = values == null ? Map.of() : Map.copyOf(values);
    }
    void only(String... keys) {
        if (!Set.of(keys).containsAll(values.keySet())) throw new IllegalArgumentException("Unknown argument");
    }
    int integer(String key, int fallback, int min, int max) {
        if (!values.containsKey(key)) return fallback;
        if (!(values.get(key) instanceof Number number)) throw new IllegalArgumentException(key + " must be an integer");
        try {
            int value = new BigDecimal(number.toString()).intValueExact();
            if (value < min || value > max) throw new IllegalArgumentException(key + " is outside its allowed range");
            return value;
        } catch (ArithmeticException e) { throw new IllegalArgumentException(key + " must be an integer"); }
    }
    BigDecimal weight() {
        if (!(values.get("current_weight_kg") instanceof Number number)) throw new IllegalArgumentException("current_weight_kg is required");
        var value = new BigDecimal(number.toString());
        if (value.signum() < 0 || value.compareTo(new BigDecimal("1000")) > 0 || value.scale() > 2)
            throw new IllegalArgumentException("current_weight_kg must be 0 to 1000 with at most two decimals");
        return value;
    }
    UUID id(String key, boolean required) {
        Object value = values.get(key);
        if (value == null && !required) return null;
        if (!(value instanceof String text) || !text.matches("[0-9a-fA-F-]{36}")) throw new IllegalArgumentException(key + " must be a UUID");
        try { return UUID.fromString(text); } catch (IllegalArgumentException e) { throw new IllegalArgumentException(key + " must be a UUID"); }
    }
    boolean bool(String key, boolean fallback) {
        if (!values.containsKey(key)) return fallback;
        if (!(values.get(key) instanceof Boolean result)) throw new IllegalArgumentException(key + " must be boolean");
        return result;
    }
    int page() { return integer("page", 0, 0, 399); }
    int limit() { return integer("limit", 10, 1, 25); }
    PageRequest paging() { return PageRequest.of(page(), limit()); }
    record Range(LocalDate start, LocalDate end, ZoneId zone) {
        // Existing timestamp columns contain server-local wall times. Translate boundaries,
        // not historical records; date-only meal/weight columns use start/end unchanged.
        LocalDateTime startTime() { return storedTime(start); }
        LocalDateTime endTime() { return storedTime(end.plusDays(1)); }
        private LocalDateTime storedTime(LocalDate date) {
            return date.atStartOfDay(zone).withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
        }
    }
    Range range(LocalDate today, ZoneId zone) {
        try {
            LocalDate end = date("end_date", today);
            LocalDate start = date("start_date", end.minusDays(29));
            if (start.isBefore(LocalDate.of(1900, 1, 1)) || start.isAfter(end)
                    || end.isAfter(today) || ChronoUnit.DAYS.between(start, end) > 365)
                throw new IllegalArgumentException("Use an inclusive date range of at most 366 days, ending no later than today");
            return new Range(start, end, zone);
        } catch (java.time.DateTimeException e) { throw new IllegalArgumentException("Dates must use YYYY-MM-DD"); }
    }
    private LocalDate date(String key, LocalDate fallback) {
        if (!values.containsKey(key)) return fallback;
        if (!(values.get(key) instanceof String text) || !text.matches("\\d{4}-\\d{2}-\\d{2}"))
            throw new IllegalArgumentException("Dates must use YYYY-MM-DD");
        return LocalDate.parse(text);
    }
}
