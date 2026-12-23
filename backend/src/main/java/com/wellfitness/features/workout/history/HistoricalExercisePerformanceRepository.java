package com.wellfitness.features.workout.history;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface HistoricalExercisePerformanceRepository extends JpaRepository<HistoricalExercisePerformance, UUID> {
    List<HistoricalExercisePerformance> findByUserIdOrderBySourceKeyAsc(UUID userId);
    List<HistoricalExercisePerformance> findByUserIdAndExerciseIdOrderBySourceKeyAsc(UUID userId, UUID exerciseId);
}
