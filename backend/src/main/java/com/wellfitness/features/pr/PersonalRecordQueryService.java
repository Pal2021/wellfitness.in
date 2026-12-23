package com.wellfitness.features.pr;

import com.wellfitness.features.exercise.ExerciseRepository;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.workout.history.HistoricalPerformanceService;
import com.wellfitness.features.workout.history.WeightConvention;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import java.util.stream.Collectors;

@Service @RequiredArgsConstructor
public class PersonalRecordQueryService {
    private final PersonalRecordRepository personalRecords;
    private final HistoricalPerformanceService historical;
    private final ExerciseRepository exercises;

    @Transactional(readOnly = true)
    public List<PersonalRecordView> getAll(UUID userId) {
        var live = personalRecords.findByUserIdOrderByAchievedAtDesc(userId);
        var imported = historical.bests(userId);
        var ids = new HashSet<UUID>();
        live.forEach(r -> ids.add(r.getExerciseId()));
        imported.stream().map(r -> r.getExerciseId()).filter(Objects::nonNull).forEach(ids::add);
        Map<UUID, Exercise> catalog = exercises.findAllById(ids).stream()
                .filter(e -> e.getUserId() == null || e.getUserId().equals(userId))
                .collect(Collectors.toMap(Exercise::getId, e -> e));
        Map<String, PersonalRecordView> result = new LinkedHashMap<>();
        for (var r : live) {
            var exercise = catalog.get(r.getExerciseId());
            var convention = WeightConvention.forLoggedExercise(exercise == null ? null : exercise.getEquipment(), false);
            result.put(r.getExerciseId() + ":" + convention, new PersonalRecordView(r.getId(), userId, r.getExerciseId(),
                    r.getExerciseName(), r.getWeightKg(), r.getReps(), r.getEstimated1rm(), r.getAchievedAt(),
                    r.getSessionId(), "WORKOUT", convention, false));
        }
        for (var r : imported) {
            var exercise = catalog.get(r.getExerciseId());
            UUID exerciseId = exercise == null ? null : exercise.getId();
            var view = new PersonalRecordView(r.getId(), userId, exerciseId,
                    exercise == null ? r.getOriginalExerciseName() : exercise.getName(), r.getWeightKg(), r.getReps(),
                    r.isBodyweight() ? null : HistoricalPerformanceService.estimated1rm(r.getWeightKg(), r.getReps()),
                    r.getPerformedAt(), null, "HISTORICAL", r.getWeightConvention(), r.isBodyweight());
            String identity = exerciseId == null ? "original:" + r.getOriginalExerciseName() : exerciseId.toString();
            String key = identity + ":" + r.getWeightConvention();
            var existing = result.get(key);
            // On a tie prefer the dated live record. Incompatible load conventions never compete.
            if (existing == null || (view.estimated1rm() != null && existing.estimated1rm() != null
                    && view.estimated1rm().compareTo(existing.estimated1rm()) > 0)) result.put(key, view);
        }
        return result.values().stream().sorted(Comparator
                .comparing(PersonalRecordView::achievedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(r -> Objects.toString(r.exerciseName(), ""))
                .thenComparing(r -> r.weightConvention().name())).toList();
    }
}
