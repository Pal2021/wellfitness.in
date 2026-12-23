package com.wellfitness.features.pr;

import com.wellfitness.features.workout.history.WeightConvention;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

// Read model only: the mandatory personal_records.achieved_at column is unchanged.
public record PersonalRecordView(UUID id, UUID userId, UUID exerciseId, String exerciseName,
        BigDecimal weightKg, Integer reps, BigDecimal estimated1rm, LocalDateTime achievedAt,
        UUID sessionId, String source, WeightConvention weightConvention, boolean bodyweight) {}
