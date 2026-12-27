package com.wellfitness.features.workout.history;

import com.wellfitness.features.exercise.ExerciseRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Service @RequiredArgsConstructor
@Transactional(readOnly = true)
public class HistoricalPerformanceService {
    private final HistoricalExercisePerformanceRepository performances;
    private final ExerciseRepository exercises;

    public static BigDecimal estimated1rm(BigDecimal weight, Integer reps) {
        if (weight == null || weight.signum() <= 0 || reps == null || reps <= 0) return null;
        var denominator = new BigDecimal("1.0278").subtract(new BigDecimal("0.0278").multiply(BigDecimal.valueOf(reps)));
        return denominator.signum() <= 0 ? null : weight.divide(denominator, 2, RoundingMode.HALF_UP);
    }

    public static boolean valid(HistoricalExercisePerformance row) {
        return row.getReps() != null && row.getReps() > 0 && row.getWeightConvention() != null
                && row.getWeightConvention() != WeightConvention.UNKNOWN
                && row.getWeightKg() != null && (row.isBodyweight()
                ? row.getWeightConvention() == WeightConvention.BODYWEIGHT && row.getWeightKg().signum() == 0
                : row.getWeightConvention() != WeightConvention.BODYWEIGHT && estimated1rm(row.getWeightKg(), row.getReps()) != null);
    }

    // A best historical baseline, never a fabricated "last session" or set number.
    public Optional<HistoricalExercisePerformance> baseline(UUID userId, UUID exerciseId, boolean bodyweightOnly) {
        return exercises.findById(exerciseId)
                .filter(e -> e.getUserId() == null || e.getUserId().equals(userId))
                .flatMap(e -> performances.findByUserIdAndExerciseIdOrderBySourceKeyAsc(userId, exerciseId).stream()
                        .filter(HistoricalPerformanceService::valid)
                        .filter(r -> r.getWeightConvention() == WeightConvention.forLoggedExercise(e.getEquipment(), bodyweightOnly))
                        .max(bestComparator()));
    }

    public List<HistoricalExercisePerformance> compatibleForExercise(UUID userId, UUID exerciseId) {
        return exercises.findById(exerciseId)
                .filter(e -> e.getUserId() == null || e.getUserId().equals(userId))
                .map(e -> performances.findByUserIdAndExerciseIdOrderBySourceKeyAsc(userId, exerciseId).stream()
                        .filter(HistoricalPerformanceService::valid)
                        .filter(r -> r.getWeightConvention() == WeightConvention.forLoggedExercise(e.getEquipment(), false)
                                || ("BODYWEIGHT".equalsIgnoreCase(e.getEquipment())
                                    && r.getWeightConvention() == WeightConvention.BODYWEIGHT))
                        .toList())
                .orElseGet(List::of);
    }

    public List<HistoricalExercisePerformance> bests(UUID userId) {
        Map<String, HistoricalExercisePerformance> best = new LinkedHashMap<>();
        for (var row : performances.findByUserIdOrderBySourceKeyAsc(userId)) {
            if (!valid(row)) continue;
            String identity = row.getExerciseId() == null ? "original:" + row.getOriginalExerciseName() : row.getExerciseId().toString();
            String key = identity + ":" + row.getWeightConvention();
            best.merge(key, row, (a,b) -> bestComparator().compare(a,b) >= 0 ? a : b);
        }
        return List.copyOf(best.values());
    }

    private static Comparator<HistoricalExercisePerformance> bestComparator() {
        return Comparator.comparing((HistoricalExercisePerformance r) -> r.isBodyweight()
                ? BigDecimal.valueOf(r.getReps()) : estimated1rm(r.getWeightKg(), r.getReps()))
                .thenComparing(HistoricalExercisePerformance::getWeightKg)
                .thenComparing(HistoricalExercisePerformance::getReps)
                .thenComparing(HistoricalExercisePerformance::getSourceKey, Comparator.reverseOrder());
    }
}
