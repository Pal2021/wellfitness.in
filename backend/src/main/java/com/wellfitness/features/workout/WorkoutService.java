package com.wellfitness.features.workout;

import com.wellfitness.features.workout.dto.request.LogSetRequest;
import com.wellfitness.features.workout.dto.response.SetLogResponse;
import com.wellfitness.features.workout.dto.response.ExerciseProgressSummary;
import com.wellfitness.features.workout.dto.response.ExerciseSessionProgress;
import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.common.exception.ResourceNotFoundException;
import com.wellfitness.features.workout.entity.WorkoutSession;
import com.wellfitness.features.workout.entity.WorkoutSet;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.split.entity.SplitDay;
import com.wellfitness.features.workout.WorkoutSessionRepository;
import com.wellfitness.features.workout.WorkoutSetRepository;
import com.wellfitness.features.exercise.ExerciseRepository;
import com.wellfitness.features.split.SplitDayRepository;
import com.wellfitness.features.split.SplitDayExerciseRepository;
import com.wellfitness.features.split.SplitTemplateRepository;
import com.wellfitness.features.split.SplitTemplateDayRepository;
import com.wellfitness.features.split.UserSplitRepository;
import com.wellfitness.features.streak.UserStreakRepository;
import com.wellfitness.features.pr.PersonalRecordRepository;
import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.pr.PRDetectionService;
import com.wellfitness.features.streak.StreakService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkoutService {
    private static final long MAX_SESSION_HOURS = 3;

    private final WorkoutSessionRepository sessionRepository;
    private final WorkoutSetRepository setRepository;
    private final ExerciseRepository exerciseRepository;
    private final ProgressiveOverloadService overloadService;
    private final PRDetectionService prDetectionService;
    private final StreakService streakService;
    private final SplitDayRepository splitDayRepository;
    private final jakarta.persistence.EntityManager entities;

    @Transactional
    public WorkoutSession startSession(UUID userId, UUID splitDayId) {
        // Check for existing active session
        sessionRepository.findByUserIdAndStatus(userId, "ACTIVE")
                .ifPresent(s -> {
                    throw new BadRequestException("You already have an active workout session. End it first.");
                });

        String dayLabel = null;
        if (splitDayId != null) {
            SplitDay day = splitDayRepository.findById(splitDayId)
                    .orElseThrow(() -> new ResourceNotFoundException("SplitDay", "id", splitDayId));
            if (!day.getSplit().getUserId().equals(userId) || !Boolean.TRUE.equals(day.getSplit().getIsActive())) {
                throw new BadRequestException("Choose a day from your active split");
            }
            if (Boolean.TRUE.equals(day.getIsRestDay())) {
                throw new BadRequestException("A rest day cannot start a workout");
            }
            dayLabel = day.getLabel();
        }

        WorkoutSession session = WorkoutSession.builder()
                .userId(userId)
                .splitDayId(splitDayId)
                .splitDayLabel(dayLabel)
                .startTime(LocalDateTime.now())
                .status("ACTIVE")
                .build();

        session = sessionRepository.save(session);
        log.info("Started workout session {} for user {}", session.getId(), userId);
        return session;
    }

    @Transactional
    public SetLogResponse logSet(UUID userId, UUID sessionId, LogSetRequest request) {
        WorkoutSession session = sessionRepository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("WorkoutSession", "id", sessionId));

        if (!session.getUserId().equals(userId)) {
            throw new BadRequestException("Session does not belong to you");
        }
        if (!"ACTIVE".equals(session.getStatus())) {
            throw new BadRequestException("Session is not active");
        }
        if (!session.getStartTime().plusHours(MAX_SESSION_HOURS).isAfter(LocalDateTime.now())) {
            throw new BadRequestException("Session has reached its three-hour limit");
        }
        if (setRepository.existsBySessionIdAndExerciseIdAndSetNumber(
                sessionId, request.getExerciseId(), request.getSetNumber())) {
            throw new BadRequestException("This set has already been logged");
        }

        Exercise exercise = exerciseRepository.findById(request.getExerciseId())
                .filter(e -> e.getUserId() == null || userId.equals(e.getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("Exercise", "id", request.getExerciseId()));

        // Create and save the set
        WorkoutSet workoutSet = WorkoutSet.builder()
                .session(session)
                .exerciseId(request.getExerciseId())
                .exerciseName(exercise.getName())
                .setNumber(request.getSetNumber())
                .weightKg(request.getWeightKg())
                .reps(request.getReps())
                .rpe(request.getRpe())
                .completed(true)
                .loggedAt(LocalDateTime.now())
                .build();

        // F10: PR Detection
        boolean isPr = prDetectionService.checkAndUpdatePR(
                userId, exercise.getId(), exercise.getName(),
                request.getWeightKg(), request.getReps(), sessionId);
        workoutSet.setIsPr(isPr);

        workoutSet = setRepository.save(workoutSet);

        // F08: Get previous session data
        Map<String, Object> previousSet = overloadService.getPreviousSetData(
                userId, request.getExerciseId(), request.getSetNumber());

        // F09: Get overload suggestion for next set
        Map<String, Object> overloadSuggestion = overloadService.getSuggestion(
                userId, request.getExerciseId(), request.getSetNumber(),
                request.getWeightKg(), request.getReps());

        return SetLogResponse.builder()
                .setId(workoutSet.getId())
                .exerciseId(exercise.getId())
                .exerciseName(exercise.getName())
                .setNumber(workoutSet.getSetNumber())
                .weightKg(workoutSet.getWeightKg())
                .reps(workoutSet.getReps())
                .rpe(workoutSet.getRpe())
                .completed(true)
                .isPr(isPr)
                .previousSet(previousSet)
                .overloadSuggestion(overloadSuggestion)
                .build();
    }

    /** Correct a set without appending another one; keep chronology and completed-session volume consistent. */
    @Transactional
    public WorkoutSet updateSet(UUID userId, UUID setId, BigDecimal weight, Integer reps, Integer rpe, boolean changeRpe) {
        if (weight == null || weight.signum() < 0 || weight.compareTo(new BigDecimal("1000")) > 0
                || weight.stripTrailingZeros().scale() > 2 || reps == null || reps < 1 || reps > 100
                || (rpe != null && (rpe < 1 || rpe > 10))) throw new BadRequestException("Invalid set values");
        WorkoutSet set = setRepository.findById(setId)
                .filter(s -> userId.equals(s.getSession().getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("Set not found"));
        WorkoutSession session = sessionRepository.findByIdForUpdate(set.getSession().getId())
                .filter(s -> userId.equals(s.getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("Set not found"));
        entities.refresh(session);
        entities.refresh(set);
        if (!List.of("ACTIVE", "COMPLETED").contains(session.getStatus())) throw new BadRequestException("Session cannot be edited");
        exerciseRepository.findById(set.getExerciseId()).filter(e -> e.getUserId() == null || userId.equals(e.getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("Exercise not found"));
        // Refresh after acquiring the session lock so a waiting writer cannot use a stale snapshot.
        set.setWeightKg(weight); set.setReps(reps);
        if (changeRpe) set.setRpe(rpe);
        setRepository.saveAndFlush(set);
        set.setIsPr(prDetectionService.recalculateAfterCorrection(userId, set.getExerciseId(), setId));
        if ("COMPLETED".equals(session.getStatus())) {
            session.setTotalVolumeKg(setRepository.findBySessionIdOrderByLoggedAtAsc(session.getId()).stream()
                    .filter(s -> Boolean.TRUE.equals(s.getCompleted()))
                    .map(s -> s.getWeightKg().multiply(BigDecimal.valueOf(s.getReps())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add));
            sessionRepository.save(session);
        }
        return set;
    }

    /**
     * RULE 4 — On session END: total_volume_kg = SUM(weight_kg × reps) for completed sets.
     */
    @Transactional
    public WorkoutSession endSession(UUID userId, UUID sessionId) {
        WorkoutSession session = sessionRepository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("WorkoutSession", "id", sessionId));

        if (!session.getUserId().equals(userId)) {
            throw new BadRequestException("Session does not belong to you");
        }
        if (!"ACTIVE".equals(session.getStatus())) {
            throw new BadRequestException("Session is not active");
        }

        return completeSession(session, LocalDateTime.now());
    }

    @Scheduled(fixedDelayString = "60000")
    @Transactional
    public void completeForgottenSessions() {
        LocalDateTime now = LocalDateTime.now();
        List<WorkoutSession> expired = sessionRepository.findByStatusAndStartTimeLessThanEqual(
                "ACTIVE", now.minusHours(MAX_SESSION_HOURS));
        for (WorkoutSession session : expired) {
            if ("ACTIVE".equals(session.getStatus())
                    && !session.getStartTime().plusHours(MAX_SESSION_HOURS).isAfter(now)) {
                completeSession(session, now);
            }
        }
    }

    private WorkoutSession completeSession(WorkoutSession session, LocalDateTime now) {
        UUID userId = session.getUserId();
        UUID sessionId = session.getId();
        if (!"ACTIVE".equals(session.getStatus())) {
            throw new BadRequestException("Session is not active");
        }
        // Calculate total volume (RULE 4)
        List<WorkoutSet> sets = setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId);
        BigDecimal totalVolume = sets.stream()
                .filter(WorkoutSet::getCompleted)
                .map(s -> s.getWeightKg().multiply(BigDecimal.valueOf(s.getReps())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        session.setTotalVolumeKg(totalVolume);
        LocalDateTime deadline = session.getStartTime().plusHours(MAX_SESSION_HOURS);
        session.setEndTime(now.isBefore(deadline) ? now : deadline);
        session.setStatus("COMPLETED");

        // Update streak (RULE 3)
        streakService.updateStreakOnWorkoutComplete(userId);

        log.info("Ended session {} for user {}: {} sets, {}kg total volume",
                sessionId, userId, sets.size(), totalVolume);

        return sessionRepository.save(session);
    }

    public WorkoutSession getActiveSession(UUID userId) {
        return sessionRepository.findByUserIdAndStatus(userId, "ACTIVE").orElse(null);
    }

    public WorkoutSession getSessionById(UUID userId, UUID sessionId) {
        WorkoutSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("WorkoutSession", "id", sessionId));
        if (!session.getUserId().equals(userId)) {
            throw new BadRequestException("Session does not belong to you");
        }
        return session;
    }

    public Page<WorkoutSession> getHistory(UUID userId, int page, int size) {
        Pageable pageable = PageRequest.of(page, size);
        return sessionRepository.findByUserIdAndStatusOrderByStartTimeDesc(
                userId, "COMPLETED", pageable);
    }

    public List<WorkoutSet> getSessionSets(UUID userId, UUID sessionId) {
        getSessionById(userId, sessionId);
        return setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId);
    }

    public long getTotalWorkoutCount(UUID userId) {
        return sessionRepository.countByUserIdAndStatus(userId, "COMPLETED");
    }

    public List<WorkoutSession> getRecentSessions(UUID userId, int limit) {
        return sessionRepository.findRecentCompleted(userId, PageRequest.of(0, limit));
    }

    public List<WorkoutSet> getExerciseHistory(UUID userId, UUID exerciseId) {
        List<WorkoutSet> sets = setRepository.findPreviousSetsForExercise(userId, exerciseId);
        return sets.size() > 30 ? sets.subList(0, 30) : sets;
    }

    public List<ExerciseProgressSummary> getExerciseProgressSummaries(UUID userId) {
        return setRepository.findExerciseProgressSummaries(userId);
    }

    @Transactional(readOnly = true)
    public List<ExerciseSessionProgress> getExerciseSessionHistory(UUID userId, UUID exerciseId) {
        Map<UUID, List<WorkoutSet>> bySession = new LinkedHashMap<>();
        for (WorkoutSet set : setRepository.findCompletedSessionHistoryForExercise(userId, exerciseId)) {
            bySession.computeIfAbsent(set.getSession().getId(), ignored -> new ArrayList<>()).add(set);
        }

        return bySession.values().stream().map(sets -> {
            WorkoutSession session = sets.get(0).getSession();
            BigDecimal volume = sets.stream()
                    .map(set -> set.getWeightKg().multiply(BigDecimal.valueOf(set.getReps())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal bestWeight = sets.stream()
                    .map(WorkoutSet::getWeightKg)
                    .max(BigDecimal::compareTo)
                    .orElse(BigDecimal.ZERO);
            List<ExerciseSessionProgress.ExerciseSetProgress> setDetails = sets.stream()
                    .map(set -> new ExerciseSessionProgress.ExerciseSetProgress(
                            set.getSetNumber(), set.getWeightKg(), set.getReps(),
                            set.getRpe(), Boolean.TRUE.equals(set.getIsPr())))
                    .toList();
            return new ExerciseSessionProgress(session.getId(), session.getStartTime(),
                    session.getSplitDayLabel(), volume, bestWeight, setDetails);
        }).toList();
    }
}
