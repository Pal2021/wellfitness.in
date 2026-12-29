package com.wellfitness.features.workout.history;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface HistoricalExercisePerformanceRepository extends JpaRepository<HistoricalExercisePerformance, UUID> {
    @org.springframework.data.jpa.repository.Query("SELECT h FROM HistoricalExercisePerformance h WHERE h.userId=:user " +
            "AND h.exerciseId=:exercise AND h.weightConvention IN :conventions " +
            "AND ((h.performedAt>=:start AND h.performedAt<:end) OR (:undated=true AND h.performedAt IS NULL)) " +
            "ORDER BY CASE WHEN h.performedAt IS NULL THEN 1 ELSE 0 END, h.performedAt DESC, h.sourceKey ASC, h.id ASC")
    org.springframework.data.domain.Slice<HistoricalExercisePerformance> findMcpHistory(
            @org.springframework.data.repository.query.Param("user") UUID user,
            @org.springframework.data.repository.query.Param("exercise") UUID exercise,
            @org.springframework.data.repository.query.Param("conventions") java.util.Collection<WeightConvention> conventions,
            @org.springframework.data.repository.query.Param("start") java.time.LocalDateTime start,
            @org.springframework.data.repository.query.Param("end") java.time.LocalDateTime end,
            @org.springframework.data.repository.query.Param("undated") boolean undated,
            org.springframework.data.domain.Pageable page);
    List<HistoricalExercisePerformance> findByUserIdOrderBySourceKeyAsc(UUID userId);
    List<HistoricalExercisePerformance> findByUserIdAndExerciseIdOrderBySourceKeyAsc(UUID userId, UUID exerciseId);
}
