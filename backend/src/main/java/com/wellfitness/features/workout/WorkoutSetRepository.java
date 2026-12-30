package com.wellfitness.features.workout;

import com.wellfitness.features.workout.entity.WorkoutSet;
import com.wellfitness.features.workout.dto.response.ExerciseProgressSummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface WorkoutSetRepository extends JpaRepository<WorkoutSet, UUID> {

    org.springframework.data.domain.Slice<WorkoutSet> findBySessionIdOrderBySetNumberAscIdAsc(UUID sessionId, Pageable page);

    interface McpSet {
        UUID getId(); UUID getSessionId(); UUID getExerciseId(); String getExerciseName();
        java.time.LocalDateTime getPerformedAt(); Integer getSetNumber(); java.math.BigDecimal getWeightKg();
        Integer getReps(); Integer getRpe(); String getEquipment();
    }

    @Query("SELECT w.id AS id, s.id AS sessionId, w.exerciseId AS exerciseId, w.exerciseName AS exerciseName, " +
            "s.startTime AS performedAt, w.setNumber AS setNumber, w.weightKg AS weightKg, " +
            "w.reps AS reps, w.rpe AS rpe, e.equipment AS equipment FROM WorkoutSet w JOIN w.session s " +
            "JOIN Exercise e ON e.id=w.exerciseId WHERE s.userId=:user AND s.status='COMPLETED' " +
            "AND w.completed=true AND (e.userId IS NULL OR e.userId=:user) " +
            "AND s.startTime>=:start AND s.startTime<:end AND (:exercise IS NULL OR w.exerciseId=:exercise) " +
            "AND (:session IS NULL OR s.id=:session) ORDER BY s.startTime DESC, s.id DESC, w.setNumber ASC, w.id ASC")
    org.springframework.data.domain.Slice<McpSet> findMcpSets(@Param("user") UUID user,
            @Param("exercise") UUID exercise, @Param("session") UUID session,
            @Param("start") java.time.LocalDateTime start, @Param("end") java.time.LocalDateTime end, Pageable page);

    List<WorkoutSet> findBySessionIdOrderByLoggedAtAsc(UUID sessionId);

    List<WorkoutSet> findBySessionIdAndExerciseIdOrderBySetNumber(UUID sessionId, UUID exerciseId);

    boolean existsBySessionIdAndExerciseIdAndSetNumber(UUID sessionId, UUID exerciseId, Integer setNumber);

    @Query("SELECT ws FROM WorkoutSet ws WHERE ws.session.id IN " +
           "(SELECT s.id FROM WorkoutSession s WHERE s.userId = :userId AND s.status = 'COMPLETED') " +
           "AND ws.exerciseId = :exerciseId AND ws.completed = true " +
           "ORDER BY ws.loggedAt DESC")
    List<WorkoutSet> findPreviousSetsForExercise(@Param("userId") UUID userId,
                                                  @Param("exerciseId") UUID exerciseId);

    @Query("SELECT ws FROM WorkoutSet ws WHERE ws.session.userId = :userId " +
           "AND ws.exerciseId = :exerciseId AND ws.completed = true " +
           "ORDER BY ws.loggedAt DESC")
    List<WorkoutSet> findAllCompletedForExercise(@Param("userId") UUID userId,
                                                  @Param("exerciseId") UUID exerciseId);

    @Query("SELECT new com.wellfitness.features.workout.dto.response.ExerciseProgressSummary(" +
           "ws.exerciseId, MAX(ws.exerciseName), COUNT(DISTINCT s.id), MAX(s.startTime)) " +
           "FROM WorkoutSet ws JOIN ws.session s " +
           "WHERE s.userId = :userId AND s.status = 'COMPLETED' AND ws.completed = true " +
           "GROUP BY ws.exerciseId ORDER BY MAX(s.startTime) DESC")
    List<ExerciseProgressSummary> findExerciseProgressSummaries(@Param("userId") UUID userId);

    @Query("SELECT ws FROM WorkoutSet ws JOIN FETCH ws.session s " +
           "WHERE s.userId = :userId AND s.status = 'COMPLETED' " +
           "AND ws.exerciseId = :exerciseId AND ws.completed = true " +
           "ORDER BY s.startTime DESC, ws.setNumber ASC")
    List<WorkoutSet> findCompletedSessionHistoryForExercise(@Param("userId") UUID userId,
                                                            @Param("exerciseId") UUID exerciseId);

    @Query(value = "SELECT ws FROM WorkoutSet ws JOIN FETCH ws.session s " +
           "WHERE s.userId = :userId AND s.status = 'COMPLETED' AND ws.completed = true " +
           "AND REPLACE(LOWER(ws.exerciseName), ' ', '') LIKE LOWER(CONCAT('%', :name, '%')) " +
           "ORDER BY s.startTime DESC, ws.setNumber ASC",
           countQuery = "SELECT COUNT(ws) FROM WorkoutSet ws JOIN ws.session s " +
                   "WHERE s.userId = :userId AND s.status = 'COMPLETED' AND ws.completed = true " +
                   "AND REPLACE(LOWER(ws.exerciseName), ' ', '') LIKE LOWER(CONCAT('%', :name, '%'))")
    Page<WorkoutSet> findCoachExerciseHistory(@Param("userId") UUID userId,
            @Param("name") String name, Pageable pageable);
}
