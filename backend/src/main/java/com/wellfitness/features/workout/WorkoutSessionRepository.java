package com.wellfitness.features.workout;

import com.wellfitness.features.workout.entity.WorkoutSession;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import jakarta.persistence.LockModeType;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WorkoutSessionRepository extends JpaRepository<WorkoutSession, UUID> {

    Optional<WorkoutSession> findByUserIdAndStatus(UUID userId, String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<WorkoutSession> findByStatusAndStartTimeLessThanEqual(String status, LocalDateTime cutoff);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT ws FROM WorkoutSession ws WHERE ws.id = :id")
    Optional<WorkoutSession> findByIdForUpdate(@Param("id") UUID id);

    Page<WorkoutSession> findByUserIdAndStatusOrderByStartTimeDesc(UUID userId, String status, Pageable pageable);

    @Query("SELECT ws FROM WorkoutSession ws WHERE ws.userId = :userId AND ws.status = 'COMPLETED' " +
           "ORDER BY ws.startTime DESC")
    List<WorkoutSession> findRecentCompleted(@Param("userId") UUID userId, Pageable pageable);

    @Query("SELECT ws FROM WorkoutSession ws WHERE ws.userId = :userId AND ws.status = 'COMPLETED' " +
           "AND ws.startTime >= :since ORDER BY ws.startTime ASC")
    List<WorkoutSession> findCompletedSince(@Param("userId") UUID userId, @Param("since") LocalDateTime since);

    @Query("SELECT ws FROM WorkoutSession ws WHERE ws.userId = :userId AND ws.status = 'COMPLETED' " +
           "AND ws.startTime >= :start AND ws.startTime < :end ORDER BY ws.startTime DESC")
    List<WorkoutSession> findCompletedInRange(@Param("userId") UUID userId,
            @Param("start") LocalDateTime start, @Param("end") LocalDateTime end, Pageable pageable);

    long countByUserIdAndStatus(UUID userId, String status);
}
