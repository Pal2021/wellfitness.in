package com.wellfitness.features.pr;

import com.wellfitness.features.pr.entity.PersonalRecord;
import com.wellfitness.features.pr.PersonalRecordRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

/**
 * RULE 2 — PR Detection using Brzycki Formula.
 * estimated_1rm = weight / (1.0278 - 0.0278 × reps)
 * If new_1rm > best_previous → isPR = true.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PRDetectionService {

    private final PersonalRecordRepository personalRecordRepository;
    private final com.wellfitness.features.workout.history.HistoricalPerformanceService historical;
    private final com.wellfitness.features.workout.WorkoutSetRepository sets;

    /**
     * Calculate estimated 1RM using Brzycki formula and check if it's a new PR.
     * Returns true if a new PR was set.
     */
    @Transactional
    public boolean checkAndUpdatePR(UUID userId, UUID exerciseId, String exerciseName,
                                    BigDecimal weightKg, int reps, UUID sessionId) {
        if (reps <= 0 || weightKg.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }

        // Brzycki Formula: estimated_1rm = weight / (1.0278 - 0.0278 × reps)
        BigDecimal denominator = BigDecimal.valueOf(1.0278)
                .subtract(BigDecimal.valueOf(0.0278).multiply(BigDecimal.valueOf(reps)));

        // Avoid division by zero or negative (happens when reps > 37)
        if (denominator.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }

        BigDecimal estimated1rm = weightKg.divide(denominator, 2, RoundingMode.HALF_UP);

        Optional<PersonalRecord> existingPR =
                personalRecordRepository.findByUserIdAndExerciseId(userId, exerciseId);

        if (existingPR.isPresent()) {
            PersonalRecord pr = existingPR.get();
            if (estimated1rm.compareTo(pr.getEstimated1rm()) > 0) {
                // New PR — update existing record
                pr.setWeightKg(weightKg);
                pr.setReps(reps);
                pr.setEstimated1rm(estimated1rm);
                pr.setAchievedAt(LocalDateTime.now());
                pr.setSessionId(sessionId);
                personalRecordRepository.save(pr);
                log.info("New logged best for user {} on {}: {}kg × {} (1RM: {}kg)",
                        userId, exerciseName, weightKg, reps, estimated1rm);
                return exceedsHistoricalBest(userId, exerciseId, estimated1rm);
            }
            return false;
        } else {
            // Store the first logged best with its real date; imported bests may still be higher.
            PersonalRecord pr = PersonalRecord.builder()
                    .userId(userId)
                    .exerciseId(exerciseId)
                    .exerciseName(exerciseName)
                    .weightKg(weightKg)
                    .reps(reps)
                    .estimated1rm(estimated1rm)
                    .achievedAt(LocalDateTime.now())
                    .sessionId(sessionId)
                    .build();
            personalRecordRepository.save(pr);
            log.info("First logged best for user {} on {}: {}kg × {} (1RM: {}kg)",
                    userId, exerciseName, weightKg, reps, estimated1rm);
            return exceedsHistoricalBest(userId, exerciseId, estimated1rm);
        }
    }

    private boolean exceedsHistoricalBest(UUID userId, UUID exerciseId, BigDecimal estimate) {
        return historical.baseline(userId, exerciseId, false)
                .map(r -> estimate.compareTo(com.wellfitness.features.workout.history.HistoricalPerformanceService
                        .estimated1rm(r.getWeightKg(), r.getReps())) > 0).orElse(true);
    }

    @Transactional
    public boolean recalculateAfterCorrection(UUID userId, UUID exerciseId, UUID changedSetId) {
        var candidates = sets.findAllCompletedForExercise(userId, exerciseId);
        var best = candidates.stream().filter(s -> s.getLoggedAt() != null && estimate(s.getWeightKg(), s.getReps()) != null)
                .max(java.util.Comparator.comparing((com.wellfitness.features.workout.entity.WorkoutSet s) -> estimate(s.getWeightKg(), s.getReps()))
                        .thenComparing(s -> s.getLoggedAt(), java.util.Comparator.reverseOrder())).orElse(null);
        var existing = personalRecordRepository.findByUserIdAndExerciseId(userId, exerciseId).orElse(null);
        // Preserve a dated standalone/legacy best that cannot be rebuilt from saved sets.
        boolean detached = existing != null && candidates.stream().noneMatch(s -> s.getSession().getId().equals(existing.getSessionId()));
        if (detached && (best == null || existing.getEstimated1rm().compareTo(estimate(best.getWeightKg(), best.getReps())) >= 0)) return false;
        if (best == null) {
            if (existing != null) personalRecordRepository.delete(existing);
            return false;
        }
        PersonalRecord pr = existing == null ? new PersonalRecord() : existing;
        var estimated = estimate(best.getWeightKg(), best.getReps());
        pr.setUserId(userId); pr.setExerciseId(exerciseId); pr.setExerciseName(best.getExerciseName());
        pr.setWeightKg(best.getWeightKg()); pr.setReps(best.getReps()); pr.setEstimated1rm(estimated);
        pr.setSessionId(best.getSession().getId()); pr.setAchievedAt(best.getLoggedAt());
        personalRecordRepository.save(pr);
        return best.getId().equals(changedSetId) && exceedsHistoricalBest(userId, exerciseId, estimated);
    }

    private static BigDecimal estimate(BigDecimal weight, int reps) {
        BigDecimal denominator = new BigDecimal("1.0278").subtract(new BigDecimal("0.0278").multiply(BigDecimal.valueOf(reps)));
        return weight.signum() <= 0 || reps < 1 || denominator.signum() <= 0 ? null : weight.divide(denominator, 2, RoundingMode.HALF_UP);
    }
}
