package com.wellfitness.features.workout;

import com.wellfitness.features.workout.dto.request.LogSetRequest;
import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.common.response.PagedResponse;
import com.wellfitness.features.workout.dto.response.SetLogResponse;
import com.wellfitness.features.workout.dto.response.ExerciseProgressSummary;
import com.wellfitness.features.workout.dto.response.ExerciseSessionProgress;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.workout.entity.WorkoutSession;
import com.wellfitness.features.workout.entity.WorkoutSet;
import com.wellfitness.features.workout.WorkoutService;
import com.wellfitness.features.workout.history.HistoricalExercisePerformance;
import com.wellfitness.features.workout.history.HistoricalPerformanceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/workouts")
@RequiredArgsConstructor
public class WorkoutController {

    private final WorkoutService workoutService;
    private final HistoricalPerformanceService historicalPerformances;

    @PostMapping("/start")
    public ResponseEntity<ApiResponse<WorkoutSession>> startSession(
            @AuthenticationPrincipal User user,
            @RequestBody(required = false) Map<String, String> body) {
        UUID splitDayId = null;
        if (body != null && body.containsKey("splitDayId")) {
            splitDayId = UUID.fromString(body.get("splitDayId"));
        }
        WorkoutSession session = workoutService.startSession(user.getId(), splitDayId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(session, "Workout started"));
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<WorkoutSession>> getActiveSession(
            @AuthenticationPrincipal User user) {
        WorkoutSession session = workoutService.getActiveSession(user.getId());
        return ResponseEntity.ok(ApiResponse.success(session));
    }

    @PostMapping("/{sessionId}/sets")
    public ResponseEntity<ApiResponse<SetLogResponse>> logSet(
            @AuthenticationPrincipal User user,
            @PathVariable UUID sessionId,
            @Valid @RequestBody LogSetRequest request) {
        SetLogResponse response = workoutService.logSet(user.getId(), sessionId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(response, response.isPr() ? "New PR! 🏆" : "Set logged"));
    }

    @PostMapping("/{sessionId}/end")
    public ResponseEntity<ApiResponse<WorkoutSession>> endSession(
            @AuthenticationPrincipal User user,
            @PathVariable UUID sessionId) {
        WorkoutSession session = workoutService.endSession(user.getId(), sessionId);
        return ResponseEntity.ok(ApiResponse.success(session, "Workout completed! 💪"));
    }

    @GetMapping("/history")
    public ResponseEntity<PagedResponse<WorkoutSession>> getHistory(
            @AuthenticationPrincipal User user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Page<WorkoutSession> pageResult = workoutService.getHistory(user.getId(), page, size);
        return ResponseEntity.ok(PagedResponse.of(
                pageResult.getContent(), page, size, pageResult.getTotalElements()));
    }

    @GetMapping("/{sessionId}")
    public ResponseEntity<ApiResponse<WorkoutSession>> getSession(
            @AuthenticationPrincipal User user,
            @PathVariable UUID sessionId) {
        WorkoutSession session = workoutService.getSessionById(user.getId(), sessionId);
        return ResponseEntity.ok(ApiResponse.success(session));
    }

    @GetMapping("/{sessionId}/sets")
    public ResponseEntity<ApiResponse<List<WorkoutSet>>> getSessionSets(
            @AuthenticationPrincipal User user,
            @PathVariable UUID sessionId) {
        List<WorkoutSet> sets = workoutService.getSessionSets(user.getId(), sessionId);
        return ResponseEntity.ok(ApiResponse.success(sets));
    }

    @GetMapping("/exercise-history/{exerciseId}")
    public ResponseEntity<ApiResponse<List<WorkoutSet>>> getExerciseHistory(
            @AuthenticationPrincipal User user,
            @PathVariable UUID exerciseId) {
        List<WorkoutSet> sets = workoutService.getExerciseHistory(user.getId(), exerciseId);
        return ResponseEntity.ok(ApiResponse.success(sets));
    }

    @GetMapping("/exercise-history/{exerciseId}/imported")
    public ResponseEntity<ApiResponse<List<HistoricalExercisePerformance>>> importedExerciseHistory(
            @AuthenticationPrincipal User user, @PathVariable UUID exerciseId) {
        return ResponseEntity.ok(ApiResponse.success(
                historicalPerformances.compatibleForExercise(user.getId(), exerciseId)));
    }

    @GetMapping("/exercise-progress")
    public ResponseEntity<ApiResponse<List<ExerciseProgressSummary>>> getExerciseProgress(
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(ApiResponse.success(
                workoutService.getExerciseProgressSummaries(user.getId())));
    }

    @GetMapping("/exercise-progress/{exerciseId}")
    public ResponseEntity<ApiResponse<List<ExerciseSessionProgress>>> getExerciseSessionHistory(
            @AuthenticationPrincipal User user,
            @PathVariable UUID exerciseId) {
        return ResponseEntity.ok(ApiResponse.success(
                workoutService.getExerciseSessionHistory(user.getId(), exerciseId)));
    }
}
