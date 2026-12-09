package com.wellfitness.features.planning;

import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.features.diet.dto.NutritionTargetRequest;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.List;
import static com.wellfitness.features.planning.PlanModels.*;
import static org.assertj.core.api.Assertions.*;

class PlanningRulesTest {
    private final PlanningRules rules=new PlanningRules();
    private final FitnessAssessmentService assessment=new FitnessAssessmentService(rules);
    private final NutritionRecommendationService nutrition=new NutritionRecommendationService(rules);
    static Input input() {
        return Input.builder().age(30).heightCm(180).weightKg(new BigDecimal("80")).metabolicSex("MALE")
                .goal("LOSE_WEIGHT").experience("BEGINNER").daysPerWeek(2).weekdays(List.of("MON","THU"))
                .sessionMinutes(45).equipment(List.of("DUMBBELL","BODYWEIGHT")).activityLevel("SEDENTARY")
                .specialContext("NONE_REPORTED").build();
    }
    @Test void mifflinCalculationAndMacrosAreDeterministic() {
        var input=input(); var metrics=assessment.assess(input);
        assertThat(metrics.bmi()).isEqualTo(24.7);
        assertThat(metrics.bmr()).isEqualTo(1780);
        assertThat(metrics.tdee()).isEqualTo(2136);
        var target=nutrition.recommend(input,metrics);
        assertThat(target).isEqualTo(nutrition.recommend(input,assessment.assess(input)));
        assertThat(target.calories()).isEqualTo(1820);
        double energy=target.proteinGrams().doubleValue()*4+target.carbsGrams().doubleValue()*4+target.fatGrams().doubleValue()*9;
        assertThat(Math.abs(energy-target.calories())).isLessThanOrEqualTo(0.5);
        input.setMetabolicSex("FEMALE");
        assertThat(assessment.assess(input).bmr()).isEqualTo(1614);
    }
    @Test void minorsPregnancyMedicalNeedsAndSkippedScreeningWithholdGenericRecommendations() {
        for (String context:List.of("PREGNANT_OR_BREASTFEEDING","MEDICAL_GUIDANCE","UNSPECIFIED")) {
            var input=input(); input.setSpecialContext(context);
            assertThat(assessment.assess(input).eligible()).isFalse();
            assertThat(nutrition.recommend(input,assessment.assess(input))).isNull();
        }
        var child=input(); child.setAge(16);
        assertThat(assessment.assess(child).bmi()).isNull();
        assertThat(assessment.assess(child).eligible()).isFalse();
        var limitation=input(); limitation.setPhysicalLimitations("Recent injury");
        assertThat(assessment.assess(limitation).eligible()).isFalse();
    }
    @Test void optionalEquationInputAndManualModeNeverFabricateCalorieTargets() {
        var input=input(); input.setMetabolicSex("UNSPECIFIED");
        assertThat(assessment.assess(input).bmr()).isNull();
        assertThat(nutrition.recommend(input,assessment.assess(input))).isNull();
        input.setMetabolicSex("MALE"); input.setMode("MANUAL");
        assertThat(nutrition.recommend(input,assessment.assess(input))).isNull();
    }
    @Test void invalidScheduleDirectionAndMacroEnergyAreRejected() {
        var validation=new PlanValidationService(rules);
        var input=input(); input.setWeekdays(List.of("MON","MON"));
        assertThatThrownBy(() -> validation.preferences(input)).isInstanceOf(BadRequestException.class);
        input.setWeekdays(List.of("MON","THU")); input.setTargetWeightKg(new BigDecimal("90"));
        assertThatThrownBy(() -> validation.preferences(input)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> validation.nutrition(new NutritionTargetRequest(2000,new BigDecimal("100"),new BigDecimal("100"),new BigDecimal("50"))))
                .isInstanceOf(BadRequestException.class);
    }
    @Test void completeOnboardingAutofillsNutritionWithoutAiAndExplainsWhyLowTargetsAreWithheld() {
        var input=input(); input.setAge(25); input.setHeightCm(173); input.setWeightKg(new BigDecimal("56")); input.setGoal("STAY_FIT");
        var target=nutrition.recommend(input,assessment.assess(input));
        assertThat(target).isNotNull(); assertThat(target.calories()).isEqualTo(1830);
        input.setMeasurementSystem("US");
        assertThat(nutrition.recommend(input,assessment.assess(input))).isEqualTo(target);
        input.setMeasurementSystem("METRIC");
        new PlanValidationService(rules).nutrition(new NutritionTargetRequest(target.calories(),target.proteinGrams(),target.carbsGrams(),target.fatGrams()));
        input.setGoal("LOSE_WEIGHT");
        assertThat(nutrition.recommend(input,assessment.assess(input))).isNull();
        input.setGoal("STAY_FIT"); input.setMetabolicSex("UNSPECIFIED");
        assertThat(nutrition.recommend(input,assessment.assess(input))).isNull();
    }
}
