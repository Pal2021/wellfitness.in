package com.wellfitness.features.workout.history;

import java.util.Locale;

public enum WeightConvention {
    TOTAL_LOAD, DUMBBELL_PER_HAND, BARBELL_PLATES_ONLY, MACHINE_STACK, BODYWEIGHT, UNKNOWN;

    // Confirmed logging conventions. Never add a guessed bar weight or double a dumbbell load.
    public static WeightConvention forLoggedExercise(String equipment, boolean bodyweightOnly) {
        return switch (equipment == null ? "" : equipment.toUpperCase(Locale.ROOT)) {
            case "DUMBBELL" -> DUMBBELL_PER_HAND;
            case "MACHINE", "CABLE" -> MACHINE_STACK;
            case "BODYWEIGHT" -> bodyweightOnly ? BODYWEIGHT : TOTAL_LOAD;
            default -> TOTAL_LOAD;
        };
    }
}
