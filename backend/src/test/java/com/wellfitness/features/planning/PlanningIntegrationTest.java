package com.wellfitness.features.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.diet.*;
import com.wellfitness.features.diet.dto.*;
import com.wellfitness.features.exercise.ExerciseRepository;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.profile.*;
import com.wellfitness.features.split.*;
import com.wellfitness.features.split.entity.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.*;
import static com.wellfitness.features.planning.PlanModels.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doThrow;

@DataJpaTest(properties={"spring.jpa.show-sql=false","app.ai.features.enabled=false"})
@Import({PersonalizedPlanService.class,FitnessAssessmentService.class,NutritionRecommendationService.class,
        TrainingRecommendationService.class,PlanValidationService.class,PlanningRules.class,SplitTemplateService.class,
        SplitService.class,DietService.class,BodyMeasurementService.class,ObjectMapper.class})
@Transactional(propagation=Propagation.NOT_SUPPORTED)
class PlanningIntegrationTest {
    @Autowired PersonalizedPlanService service;
    @Autowired PersonalizedPlanRepository plans;
    @Autowired UserRepository users;
    @Autowired SplitTemplateRepository templates;
    @Autowired ExerciseRepository exercises;
    @Autowired UserSplitRepository splits;
    @Autowired BodyMeasurementRepository measurements;
    @SpyBean DietService diet;
    private UUID owner;
    private Input input;

    @BeforeEach void setup() {
        owner=users.saveAndFlush(User.builder().name("Planning test").email(UUID.randomUUID()+"@example.test")
                .bodyweightKg(new BigDecimal("75")).heightCm(180).onboardingComplete(false).build()).getId();
        input=PlanningRulesTest.input();
        var exercise=exercises.saveAndFlush(Exercise.builder().name("Fixture dumbbell "+UUID.randomUUID()).muscleGroup("CHEST").equipment("DUMBBELL").difficulty("BEGINNER").build());
        var template=SplitTemplate.builder().name("Fixture plan").shortName("FULL_BODY").frequencyDays(2).difficulty("BEGINNER").build();
        template.getDays().add(SplitTemplateDay.builder().template(template).dayOfWeek("MON").label("Full body")
                .isRestDay(false).displayOrder(1).exercises("[{\"name\":\""+exercise.getName()+"\",\"sets\":3,\"reps\":10}]").build());
        input.setTemplateId(templates.saveAndFlush(template).getId());
    }
    private Activation activation(boolean keep) {
        var preview=service.preview(owner,input); var n=preview.nutrition();
        return new Activation(UUID.randomUUID(),true,input,new NutritionTargetRequest(n.calories(),n.proteinGrams(),n.carbsGrams(),n.fatGrams()),keep,false,preview.training().schedule());
    }
    @Test void previewIsReadOnlyAndActivationPopulatesExistingFeaturesWithoutDuplicates() {
        var preview=service.preview(owner,input);
        assertThat(plans.findByUserIdAndActiveTrue(owner)).isEmpty();
        assertThat(splits.findByUserIdAndIsActiveTrue(owner)).isEmpty();
        assertThat(diet.getDay(owner,LocalDate.now()).targets()).isNull();
        assertThat(preview.training().schedule()).hasSize(7);
        assertThat(preview.training().schedule().stream().filter(day -> !day.restDay()).map(Day::dayOfWeek)).containsExactly("MON","THU");
        var request=activation(false);
        var current=service.activate(owner,request);
        assertThat(current.currentTargets().calories()).isEqualTo(preview.nutrition().calories());
        assertThat(current.currentSplit().getDays()).hasSize(7);
        UUID splitId=current.currentSplit().getId();
        assertThat(service.activate(owner,request).currentSplit().getId()).isEqualTo(splitId);
        assertThat(measurements.findByUserIdAndLoggedDate(owner,LocalDate.now())).isPresent();
        assertThat(users.findById(owner).orElseThrow().getOnboardingComplete()).isTrue();
        assertThat(service.current(UUID.randomUUID()).currentSplit()).isNull();
    }
    @Test void existingManualTargetsStayUnchangedDuringPreviewAndKeepActivation() {
        var custom=new NutritionTargetRequest(2100,new BigDecimal("150"),new BigDecimal("240"),new BigDecimal("60"));
        diet.saveTargets(owner,custom);
        service.preview(owner,input);
        assertThat(diet.getDay(owner,LocalDate.now()).targets().calories()).isEqualTo(2100);
        service.activate(owner,activation(true));
        assertThat(diet.getDay(owner,LocalDate.now()).targets().calories()).isEqualTo(2100);
    }
    @Test void midActivationFailureRollsBackMeasurementsAndUserChanges() {
        var request=activation(false);
        doThrow(new IllegalStateException("Simulated persistence failure")).when(diet).saveTargets(eq(owner),any());
        assertThatThrownBy(() -> service.activate(owner,request)).isInstanceOf(IllegalStateException.class);
        assertThat(users.findById(owner).orElseThrow().getBodyweightKg()).isEqualByComparingTo("75");
        assertThat(users.findById(owner).orElseThrow().getOnboardingComplete()).isFalse();
        assertThat(measurements.findByUserIdAndLoggedDate(owner,LocalDate.now())).isEmpty();
        assertThat(splits.findByUserIdAndIsActiveTrue(owner)).isEmpty();
        assertThat(plans.findById(request.activationId())).isEmpty();
    }
    @Test void keepingTrainingStoresTheActualSavedScheduleInTheApprovedPlan() {
        var initial=service.activate(owner,activation(false));
        var request=activation(true);
        var proposed=new ArrayList<>(request.schedule());
        proposed.set(0,new Day("MON","Changed proposal",false,List.of()));
        var kept=service.activate(owner,new Activation(request.activationId(),true,input,request.nutrition(),true,true,proposed));
        assertThat(kept.currentSplit().getId()).isEqualTo(initial.currentSplit().getId());
        assertThat(kept.approvedPlan().training().schedule().get(0).label()).isEqualTo(initial.approvedPlan().training().schedule().get(0).label());
        assertThat(kept.approvedPlan().training().schedule().get(0).exercises()).isNotEmpty();
    }
    @Test void concurrentDuplicateActivationsReturnOnePlan() throws Exception {
        var request=activation(false); var pool=Executors.newFixedThreadPool(2);
        try {
            var first=pool.submit(() -> service.activate(owner,request));
            var second=pool.submit(() -> service.activate(owner,request));
            assertThat(first.get(20,TimeUnit.SECONDS).currentSplit().getId()).isEqualTo(second.get(20,TimeUnit.SECONDS).currentSplit().getId());
        } finally { pool.shutdownNow(); }
    }
    @Test void incompatibleExercisesAreRejectedBeforeSavingAndTargetTimelineDoesNotIncreaseDeficit() {
        var request=activation(false);
        var bad=new ArrayList<>(request.schedule());
        bad.set(0,new Day("MON","Injected exercise",false,List.of(new ExercisePlan(UUID.randomUUID(),"Unowned",3,10))));
        assertThatThrownBy(() -> service.activate(owner,new Activation(UUID.randomUUID(),true,input,request.nutrition(),false,false,bad)))
                .isInstanceOf(BadRequestException.class);
        input.setTargetWeightKg(new BigDecimal("70")); input.setTimeframeWeeks(1);
        var fast=service.preview(owner,input);
        input.setTimeframeWeeks(52);
        assertThat(service.preview(owner,input).nutrition()).isEqualTo(fast.nutrition());
        assertThat(fast.warnings()).anyMatch(note -> note.contains("faster"));
    }
    @Test void catalogFilteringRespectsBodyweightPreferenceAndEquipment() {
        input.setWorkoutPreference("BODYWEIGHT"); input.setEquipment(List.of("BODYWEIGHT"));
        var preview=service.preview(owner,input);
        assertThat(preview.training().availableExercises()).allMatch(exercise -> exercise.equipment().equals("BODYWEIGHT"));
        assertThat(preview.training().schedule().stream().flatMap(day -> day.exercises().stream()))
                .allMatch(exercise -> preview.training().availableExercises().stream().anyMatch(available -> available.id().equals(exercise.exerciseId())));
    }
    @Test void usPreferencePersistsExistingProfileUnitsAndLocationConstrainsEquipment() {
        input.setMeasurementSystem("US"); input.setTrainingLocation("HOME");
        var result=service.activate(owner,activation(false));
        var user=users.findById(owner).orElseThrow();
        assertThat(user.getUnitsWeight()).isEqualTo("LB"); assertThat(user.getUnitsHeight()).isEqualTo("IN");
        assertThat(user.getBodyweightKg()).isEqualByComparingTo(input.getWeightKg());
        assertThat(result.preferences().getTrainingLocation()).isEqualTo("HOME");
        input.setMeasurementSystem(null);
        service.activate(owner,activation(false));
        assertThat(users.findById(owner).orElseThrow().getUnitsWeight()).isEqualTo("LB");
        input.setMeasurementSystem("METRIC");
        service.activate(owner,activation(false));
        assertThat(users.findById(owner).orElseThrow().getUnitsWeight()).isEqualTo("KG");
        input.setEquipment(List.of("MACHINE"));
        assertThatThrownBy(() -> service.preview(owner,input)).isInstanceOf(BadRequestException.class);
        input.setTrainingLocation("OUTDOOR"); input.setEquipment(List.of("BARBELL"));
        assertThatThrownBy(() -> service.preview(owner,input)).isInstanceOf(BadRequestException.class);
        input.setEquipment(List.of("BODYWEIGHT"));
        assertThat(service.preview(owner,input).training().availableExercises()).allMatch(exercise -> exercise.equipment().equals("BODYWEIGHT"));
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"SMART","MANUAL","AI_ENHANCED"})
    void everyMethodValidatesAndActivatesApprovedCustomTargets(String mode) {
        input.setMode(mode);
        var preview=service.preview(owner,input);
        var custom=new NutritionTargetRequest(1800,new BigDecimal("120"),new BigDecimal("195"),new BigDecimal("60"));
        var request=new Activation(UUID.randomUUID(),true,input,custom,false,false,preview.training().schedule());
        var result=service.activate(owner,request);
        assertThat(result.preferences().getMode()).isEqualTo(mode);
        assertThat(result.currentTargets().calories()).isEqualTo(1800);
        assertThat(result.approvedPlan().training().schedule()).hasSize(7);
        var invalid=new NutritionTargetRequest(1900,custom.proteinGrams(),custom.carbsGrams(),custom.fatGrams());
        assertThatThrownBy(() -> service.activate(owner,new Activation(UUID.randomUUID(),true,input,invalid,false,false,preview.training().schedule())))
                .isInstanceOf(BadRequestException.class);
        assertThat(service.current(owner).currentTargets().calories()).isEqualTo(1800);
    }
}

