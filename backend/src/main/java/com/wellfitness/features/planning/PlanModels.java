package com.wellfitness.features.planning;

import com.wellfitness.features.diet.dto.NutritionTargetRequest;
import com.wellfitness.features.diet.dto.NutritionValues;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public final class PlanModels {
    private PlanModels() {}
    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Input {
        @NotNull @Min(1) @Max(100) private Integer age;
        @NotNull @Min(80) @Max(250) private Integer heightCm;
        @NotNull @DecimalMin("20") @DecimalMax("500") @Digits(integer=3,fraction=2) private BigDecimal weightKg;
        @NotNull @Pattern(regexp="MALE|FEMALE|UNSPECIFIED") @Builder.Default private String metabolicSex="UNSPECIFIED";
        @NotNull @Pattern(regexp="LOSE_WEIGHT|GAIN_WEIGHT|BUILD_MUSCLE|GET_STRONGER|STAY_FIT") private String goal;
        @DecimalMin("20") @DecimalMax("500") private BigDecimal targetWeightKg;
        @Min(1) @Max(520) private Integer timeframeWeeks;
        @NotNull @Pattern(regexp="BEGINNER|INTERMEDIATE|ADVANCED") private String experience;
        @NotNull @Min(1) @Max(7) private Integer daysPerWeek;
        @NotNull @Size(min=1,max=7) private List<@NotNull @Pattern(regexp="MON|TUE|WED|THU|FRI|SAT|SUN") String> weekdays;
        @NotNull @Min(20) @Max(120) private Integer sessionMinutes;
        @NotNull @Pattern(regexp="STRENGTH|MIXED|BODYWEIGHT") @Builder.Default private String workoutPreference="STRENGTH";
        @NotNull @Size(min=1,max=15) private List<@NotNull @Pattern(regexp="[A-Z_]{2,30}") String> equipment;
        @NotNull @Pattern(regexp="SEDENTARY|LIGHT|MODERATE|VERY_ACTIVE") private String activityLevel;
        @Size(max=500) private String dietaryPreferences;
        @Size(max=500) private String physicalLimitations;
        @NotNull @Pattern(regexp="NONE_REPORTED|PREGNANT_OR_BREASTFEEDING|MEDICAL_GUIDANCE|UNSPECIFIED") @Builder.Default private String specialContext="UNSPECIFIED";
        @NotNull @Pattern(regexp="SMART|MANUAL|AI_ENHANCED") @Builder.Default private String mode="SMART";
        @Pattern(regexp="METRIC|US") private String measurementSystem;
        @NotNull @Pattern(regexp="GYM|HOME|OUTDOOR") @Builder.Default private String trainingLocation="GYM";
        private UUID templateId;
    }
    public record Assessment(Double bmi, Integer bmr, Integer tdee, boolean eligible, String explanation) {}
    public record ExerciseChoice(UUID id, String name, String equipment, String muscleGroup) {}
    public record ExercisePlan(@NotNull UUID exerciseId, @NotBlank @Size(max=100) String name,
                               @Min(1) @Max(10) int sets, @Min(1) @Max(100) int reps) {}
    public record Day(@NotNull @Pattern(regexp="MON|TUE|WED|THU|FRI|SAT|SUN") String dayOfWeek,
                      @NotBlank @Size(max=50) String label, boolean restDay,
                      @NotNull @Size(max=15) List<@NotNull @Valid ExercisePlan> exercises) {}
    public record TemplateChoice(UUID id, String name, int frequencyDays) {}
    public record Training(UUID templateId, String name, int sessionMinutes, List<Day> schedule,
                           List<TemplateChoice> alternatives, List<ExerciseChoice> availableExercises) {}
    public record Preview(String rulesVersion, Assessment assessment, String recommendedGoal,
                          NutritionValues nutrition, Training training, Integer minimumWeeks, Integer maximumWeeks,
                          List<String> explanations, List<String> warnings) {}
    public record Activation(@NotNull UUID activationId, boolean approved, @NotNull @Valid Input preferences,
                             @Valid NutritionTargetRequest nutrition, boolean keepCurrentTargets,
                             boolean keepCurrentTraining, @NotNull @Size(min=7,max=7) List<@NotNull @Valid Day> schedule) {}
}
