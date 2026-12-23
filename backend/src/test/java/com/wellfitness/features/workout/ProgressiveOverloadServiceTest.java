package com.wellfitness.features.workout;

import com.wellfitness.features.workout.entity.WorkoutSet;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgressiveOverloadServiceTest {
    @Mock WorkoutSetRepository workoutSetRepository;
    @Mock com.wellfitness.features.workout.history.HistoricalPerformanceService historical;
    @InjectMocks ProgressiveOverloadService service;

    @Test
    void suggestsIncreaseAfterMatchingPreviousWeightAndReps() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        when(workoutSetRepository.findPreviousSetsForExercise(userId, exerciseId))
                .thenReturn(List.of(previousSet()));

        Map<String, Object> suggestion = service.getSuggestion(
                userId, exerciseId, 1, new BigDecimal("80.00"), 10);

        assertEquals(0, new BigDecimal("82.50").compareTo((BigDecimal) suggestion.get("suggestedWeight")));
        assertEquals(10, suggestion.get("suggestedReps"));
    }

    @Test
    void keepsWeightWhenRepsFallBelowPreviousSession() {
        UUID userId = UUID.randomUUID();
        UUID exerciseId = UUID.randomUUID();
        when(workoutSetRepository.findPreviousSetsForExercise(userId, exerciseId))
                .thenReturn(List.of(previousSet()));

        Map<String, Object> suggestion = service.getSuggestion(
                userId, exerciseId, 1, new BigDecimal("80.00"), 8);

        assertEquals(0, new BigDecimal("80.00").compareTo((BigDecimal) suggestion.get("suggestedWeight")));
    }

    private WorkoutSet previousSet() {
        return WorkoutSet.builder().setNumber(1).weightKg(new BigDecimal("80.00"))
                .reps(10).completed(true).build();
    }

    @Test void fallsBackToCompatibleHistoryOnlyWhenDatedSessionSetIsAbsent() {
        var owner = UUID.randomUUID(); var exercise = UUID.randomUUID();
        when(workoutSetRepository.findPreviousSetsForExercise(owner, exercise)).thenReturn(List.of());
        var baseline = com.wellfitness.features.workout.history.HistoricalExercisePerformance.builder()
                .weightKg(new BigDecimal("20")).reps(10)
                .weightConvention(com.wellfitness.features.workout.history.WeightConvention.DUMBBELL_PER_HAND).build();
        when(historical.baseline(owner, exercise, false)).thenReturn(java.util.Optional.of(baseline));
        var result = service.getSuggestion(owner, exercise, 4, new BigDecimal("20"), 10);
        assertEquals(new BigDecimal("22.5"), result.get("suggestedWeight"));
        assertEquals("HISTORICAL", result.get("source"));
        assertEquals("DUMBBELL_PER_HAND", result.get("weightConvention"));
        assertEquals(new BigDecimal("20"), service.getSuggestion(owner, exercise, 4, new BigDecimal("20"), 8).get("suggestedWeight"));
    }

    @Test void datedSetsKeepPriorityAndMissingHistoryDoesNotInventBaselines() {
        var owner = UUID.randomUUID(); var exercise = UUID.randomUUID();
        when(workoutSetRepository.findPreviousSetsForExercise(owner, exercise)).thenReturn(List.of(previousSet()));
        service.getSuggestion(owner, exercise, 1, new BigDecimal("80"), 10);
        service.getPreviousSetData(owner, exercise, 1);
        org.mockito.Mockito.verifyNoInteractions(historical);
        when(workoutSetRepository.findPreviousSetsForExercise(owner, exercise)).thenReturn(List.of());
        when(historical.baseline(owner, exercise, false)).thenReturn(java.util.Optional.empty());
        org.junit.jupiter.api.Assertions.assertNull(service.getSuggestion(owner, exercise, 1, BigDecimal.TEN, 8));
    }

    @Test void bodyweightFallbackNeverSuggestsAddingGuessedBodyMass() {
        var owner = UUID.randomUUID(); var exercise = UUID.randomUUID();
        when(workoutSetRepository.findPreviousSetsForExercise(owner, exercise)).thenReturn(List.of());
        var baseline = com.wellfitness.features.workout.history.HistoricalExercisePerformance.builder()
                .weightKg(BigDecimal.ZERO).reps(13).bodyweight(true)
                .weightConvention(com.wellfitness.features.workout.history.WeightConvention.BODYWEIGHT).build();
        when(historical.baseline(owner, exercise, true)).thenReturn(java.util.Optional.of(baseline));
        assertEquals(BigDecimal.ZERO, service.getSuggestion(owner, exercise, 1, BigDecimal.ZERO, 13).get("suggestedWeight"));
        assertEquals(13, service.getPreviousSetData(owner, exercise, 1).get("reps"));
    }
}
