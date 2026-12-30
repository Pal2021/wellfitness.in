package com.wellfitness.features.exercise;

import com.wellfitness.common.exception.ResourceNotFoundException;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.exercise.ExerciseRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ExerciseService {

    private final ExerciseRepository exerciseRepository;

    public List<Exercise> getAllExercises(UUID userId, String muscleGroup, String equipment, String search) {
        return exerciseRepository.findFiltered(userId, muscleGroup, equipment, search);
    }

    public Exercise getExerciseById(UUID id) {
        return exerciseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Exercise", "id", id));
    }

    public Exercise getExerciseByName(String name) {
        return exerciseRepository.findByNameIgnoreCase(name)
                .orElseThrow(() -> new ResourceNotFoundException("Exercise", "name", name));
    }

    public Exercise saveExercise(Exercise exercise, UUID userId) {
        log.info("Creating custom exercise: {} for user: {}", exercise.getName(), userId);
        exercise.setUserId(userId);
        return exerciseRepository.save(exercise);
    }

    @org.springframework.transaction.annotation.Transactional
    public Exercise updateOwnExercise(UUID userId, UUID id, String name, String muscle, String difficulty, Boolean compound) {
        Exercise exercise = exerciseRepository.findById(id).filter(e -> userId.equals(e.getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("Exercise not found"));
        if (name != null) exercise.setName(name);
        if (muscle != null) exercise.setMuscleGroup(muscle);
        if (difficulty != null) exercise.setDifficulty(difficulty);
        if (compound != null) exercise.setIsCompound(compound);
        // Equipment is deliberately immutable here: changing it would reinterpret existing load history.
        return exerciseRepository.save(exercise);
    }
}
