package com.wellfitness.features.planning;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.diet.DietService;
import com.wellfitness.features.diet.dto.NutritionTargetRequest;
import com.wellfitness.features.diet.dto.NutritionValues;
import com.wellfitness.features.profile.BodyMeasurementService;
import com.wellfitness.features.split.SplitService;
import com.wellfitness.features.split.UserSplitRepository;
import com.wellfitness.features.split.entity.*;
import com.wellfitness.features.streak.UserStreakRepository;
import com.wellfitness.features.streak.entity.UserStreak;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import static com.wellfitness.features.planning.PlanModels.*;

@Service @RequiredArgsConstructor
public class PersonalizedPlanService {
    private final FitnessAssessmentService assessmentService;
    private final NutritionRecommendationService nutritionService;
    private final TrainingRecommendationService trainingService;
    private final PlanValidationService validation;
    private final PlanningRules rules;
    private final PersonalizedPlanRepository plans;
    private final SplitService splits;
    private final UserSplitRepository userSplits;
    private final DietService diet;
    private final BodyMeasurementService measurements;
    private final UserStreakRepository streaks;
    private final EntityManager entities;
    private final ObjectMapper mapper;

    @Transactional(readOnly=true)
    public Preview preview(UUID userId, Input input) {
        validation.preferences(input);
        var assessment=assessmentService.assess(input);
        var nutrition=nutritionService.recommend(input,assessment);
        List<String> warnings=new ArrayList<>();
        if (!assessment.eligible()) warnings.add(assessment.explanation());
        if (nutrition==null) warnings.add("No automatic nutrition targets. Keep existing targets, enter reviewed manual targets, or leave them unset.");
        Integer minimum=null, maximum=null;
        if (assessment.eligible() && input.getTargetWeightKg()!=null) {
            double targetBmi=input.getTargetWeightKg().doubleValue()/Math.pow(input.getHeightCm()/100.0,2);
            if (targetBmi<18.5 || targetBmi>=40) {
                nutrition=null;
                warnings.add("The requested target weight needs individualized assessment. A generic calorie target and timeline are withheld.");
            } else if (Set.of("LOSE_WEIGHT","GAIN_WEIGHT").contains(input.getGoal())) {
                double difference=Math.abs(input.getTargetWeightKg().doubleValue()-input.getWeightKg().doubleValue());
                double rate="LOSE_WEIGHT".equals(input.getGoal())?Math.min(rules.getMaximumLossKgPerWeek(),input.getWeightKg().doubleValue()*0.005):0.25;
                minimum=(int)Math.ceil(difference/rate);
                maximum=(int)Math.ceil(difference/("LOSE_WEIGHT".equals(input.getGoal())?Math.min(0.25,rate/2):0.1));
                if (input.getTimeframeWeeks()!=null && input.getTimeframeWeeks()<minimum)
                    warnings.add("Your requested timeframe is faster than this conservative estimate. Allow at least "+minimum+" weeks; no extra calorie restriction has been applied.");
            } else warnings.add("Scale-weight timelines cannot predict muscle or strength gains. Review performance and measurements over time.");
        }
        var training=trainingService.recommend(userId,input,assessment,warnings);
        return new Preview(rules.getVersion(),assessment,input.getGoal(),nutrition,training,minimum,maximum,
                List.of("Your stated goal is retained; BMI is not used to assign a goal.",
                        "Training days follow your selected weekdays. Exercises are filtered by equipment and experience; duration is an estimate.",
                        "Nutrition numbers are estimates. Protein and carbohydrate use 4 kcal/g; fat uses 9 kcal/g.",
                        "Timelines are rough planning ranges, not predicted outcomes. Review progress before changing targets."),warnings);
    }

    public record Current(UUID activationId, Input preferences, Preview approvedPlan,
                          NutritionValues currentTargets, UserSplit currentSplit) {}

    @Transactional(readOnly=true)
    public Current current(UUID userId) {
        var plan=plans.findByUserIdAndActiveTrue(userId).orElse(null);
        return new Current(plan==null?null:plan.getId(),plan==null?null:read(plan.getPreferencesJson(),Input.class),
                plan==null?null:read(plan.getApprovedJson(),Preview.class),diet.getDay(userId,LocalDate.now()).targets(),
                userSplits.findByUserIdAndIsActiveTrue(userId).orElse(null));
    }

    @Transactional
    public Current activate(UUID userId, Activation request) {
        if (!request.approved()) throw new BadRequestException("Review and explicitly approve your plan before activation");
        var user=entities.find(User.class,userId,LockModeType.PESSIMISTIC_WRITE);
        if (user==null) throw new BadRequestException("Authenticated user not found");
        String hash=hash(json(request));
        var replay=plans.findById(request.activationId());
        if (replay.isPresent()) {
            if (!userId.equals(replay.get().getUserId()) || !hash.equals(replay.get().getRequestHash()))
                throw new BadRequestException("Activation identifier already used; review the changed plan and try again");
            return current(userId);
        }
        var input=request.preferences();
        var recommendation=preview(userId,input);
        if (!request.keepCurrentTargets()) {
            validation.nutrition(request.nutrition());
            if (!recommendation.assessment().eligible() && request.nutrition()!=null && !"MANUAL".equals(input.getMode()))
                throw new BadRequestException("Use Manual Plan for targets reviewed by your qualified professional");
        }
        if (!request.keepCurrentTraining()) validation.schedule(input,request.schedule(),recommendation.training().availableExercises());
        user.setBodyweightKg(input.getWeightKg()); user.setHeightCm(input.getHeightCm());
        user.setGoal(input.getGoal()); user.setExperience(input.getExperience()); user.setDaysPerWeek(input.getDaysPerWeek());
        user.setOnboardingComplete(true);
        if (input.getMeasurementSystem()!=null) {
            user.setUnitsWeight("US".equals(input.getMeasurementSystem())?"LB":"KG");
            user.setUnitsHeight("US".equals(input.getMeasurementSystem())?"IN":"CM");
        }
        measurements.recordToday(user);
        if (!request.keepCurrentTargets()) diet.saveTargets(userId,request.nutrition()==null?new NutritionTargetRequest(null,null,null,null):request.nutrition());
        if (!request.keepCurrentTraining()) {
            List<SplitDay> approved=new ArrayList<>(); int order=0;
            Map<UUID,ExerciseChoice> catalog=new HashMap<>(); recommendation.training().availableExercises().forEach(e -> catalog.put(e.id(),e));
            for (Day selected:request.schedule()) {
                var day=SplitDay.builder().dayOfWeek(selected.dayOfWeek()).label(selected.label().trim())
                        .isRestDay(selected.restDay()).displayOrder(++order).build();
                int exerciseOrder=0;
                for (ExercisePlan exercise:selected.exercises()) day.getExercises().add(SplitDayExercise.builder()
                        .exerciseId(exercise.exerciseId()).exerciseName(catalog.get(exercise.exerciseId()).name())
                        .displayOrder(++exerciseOrder).defaultSets(exercise.sets()).defaultReps(exercise.reps()).build());
                approved.add(day);
            }
            splits.createPersonalized(userId,recommendation.training().templateId(),recommendation.training().name(),approved);
        }
        if (!streaks.existsByUserId(userId)) streaks.save(UserStreak.builder().userId(userId).currentStreak(0).longestStreak(0).streakFreezes(1).build());
        plans.findByUserIdAndActiveTrue(userId).ifPresent(previous -> { previous.setActive(false); plans.save(previous); });
        var plan=new PersonalizedPlan(); plan.setId(request.activationId()); plan.setUserId(userId); plan.setRequestHash(hash);
        plan.setRulesVersion(rules.getVersion()); plan.setPreferencesJson(json(input)); plan.setActive(true); plan.setActivatedAt(Instant.now());
        NutritionValues approvedNutrition=request.keepCurrentTargets()?diet.getDay(userId,LocalDate.now()).targets():request.nutrition()==null?null:
                new NutritionValues(request.nutrition().calories(),request.nutrition().proteinGrams(),request.nutrition().carbsGrams(),request.nutrition().fatGrams());
        var savedSplit=userSplits.findByUserIdAndIsActiveTrue(userId).orElse(null);
        var approvedSchedule=savedSplit==null?List.<Day>of():savedSplit.getDays().stream()
                .sorted(Comparator.comparing(SplitDay::getDisplayOrder))
                .map(day -> new Day(day.getDayOfWeek(),day.getLabel(),Boolean.TRUE.equals(day.getIsRestDay()),
                        day.getExercises().stream().sorted(Comparator.comparing(SplitDayExercise::getDisplayOrder))
                                .map(exercise -> new ExercisePlan(exercise.getExerciseId(),exercise.getExerciseName(),exercise.getDefaultSets(),exercise.getDefaultReps())).toList())).toList();
        var approvedPreview=new Preview(recommendation.rulesVersion(),recommendation.assessment(),input.getGoal(),approvedNutrition,
                new Training(savedSplit==null?null:savedSplit.getTemplateId(),savedSplit==null?"No active training plan":savedSplit.getName(),input.getSessionMinutes(),approvedSchedule,List.of(),List.of()),
                recommendation.minimumWeeks(),recommendation.maximumWeeks(),recommendation.explanations(),recommendation.warnings());
        plan.setApprovedJson(json(approvedPreview)); plans.saveAndFlush(plan);
        return current(userId);
    }

    private String json(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (JsonProcessingException ex) { throw new IllegalStateException("Cannot serialize approved plan",ex); }
    }
    private <T> T read(String value, Class<T> type) {
        try { return mapper.readValue(value,type); }
        catch (JsonProcessingException ex) { throw new IllegalStateException("Cannot read saved plan",ex); }
    }
    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }
}
