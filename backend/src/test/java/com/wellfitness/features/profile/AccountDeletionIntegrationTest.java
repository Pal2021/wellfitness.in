package com.wellfitness.features.profile;

import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.split.entity.*;
import com.wellfitness.features.workout.entity.*;
import com.wellfitness.features.diet.entity.*;
import com.wellfitness.features.diet.MealType;
import com.wellfitness.features.profile.entity.BodyMeasurement;
import com.wellfitness.features.pr.entity.PersonalRecord;
import com.wellfitness.features.streak.entity.UserStreak;
import com.wellfitness.features.planning.PersonalizedPlan;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.annotation.DirtiesContext;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

@DataJpaTest(properties = "spring.jpa.show-sql=false")
@Import(AccountDeletionService.class)
class AccountDeletionIntegrationTest {
    @Autowired EntityManager entities;
    @Autowired AccountDeletionService service;
    @Autowired PlatformTransactionManager transactions;

    private User user(String email) {
        var user = User.builder().name("Deletion fixture").email(email).build();
        entities.persist(user);
        return user;
    }

    private Exercise exercise(UUID owner) {
        var exercise = Exercise.builder().name("Fixture exercise").muscleGroup("CHEST").equipment("BODYWEIGHT").difficulty("BEGINNER").userId(owner).build();
        entities.persist(exercise);
        return exercise;
    }

    private void seed(UUID owner, Exercise exercise) {
        var split = UserSplit.builder().userId(owner).name("Fixture split").build();
        entities.persist(split);
        var day = SplitDay.builder().split(split).dayOfWeek("MON").label("Training").displayOrder(1).build();
        entities.persist(day);
        entities.persist(SplitDayExercise.builder().splitDay(day).exerciseId(exercise.getId()).displayOrder(1).build());
        var session = WorkoutSession.builder().userId(owner).splitDayId(day.getId()).build();
        entities.persist(session);
        entities.persist(WorkoutSet.builder().session(session).exerciseId(exercise.getId()).setNumber(1).weightKg(BigDecimal.TEN).reps(10).build());
        entities.persist(PersonalRecord.builder().userId(owner).exerciseId(exercise.getId()).weightKg(BigDecimal.TEN).reps(10).estimated1rm(BigDecimal.TEN).achievedAt(LocalDateTime.now()).sessionId(session.getId()).build());
        entities.persist(com.wellfitness.features.workout.history.HistoricalExercisePerformance.builder()
                .userId(owner).exerciseId(exercise.getId()).originalExerciseName("Fixture original")
                .weightKg(BigDecimal.TEN).reps(10).weightConvention(com.wellfitness.features.workout.history.WeightConvention.TOTAL_LOAD)
                .sourceKey("fixture:history").build());
        entities.persist(MealEntry.builder().userId(owner).loggedDate(LocalDate.now()).mealType(MealType.BREAKFAST).foodName("Fixture food").calories(100).build());
        entities.persist(NutritionTarget.builder().userId(owner).calories(2000).build());
        entities.persist(UserStreak.builder().userId(owner).build());
        var measurement = new BodyMeasurement();
        measurement.setUserId(owner); measurement.setLoggedDate(LocalDate.now()); entities.persist(measurement);
        var plan = new PersonalizedPlan();
        plan.setId(UUID.randomUUID()); plan.setUserId(owner); plan.setRequestHash("fixture"); plan.setRulesVersion("fixture");
        plan.setPreferencesJson("{}"); plan.setApprovedJson("{}"); plan.setActivatedAt(Instant.now()); entities.persist(plan);
        entities.flush();
        entities.createNativeQuery("insert into ai_daily_usage (id,user_id,usage_date,actions,input_tokens,output_tokens,estimated_tokens,reserved_tokens) values (:id,:user,:day,1,0,0,0,0)")
                .setParameter("id", owner + ":" + LocalDate.now()).setParameter("user", owner.toString()).setParameter("day", LocalDate.now()).executeUpdate();
    }

    private long count(String table) {
        return ((Number) entities.createNativeQuery("select count(*) from " + table).getSingleResult()).longValue();
    }

    @Test void deletesAllOwnedDataAndPreservesOtherUsersAndSharedCatalog() {
        var owner = user("delete@example.test"); var other = user("keep@example.test");
        var custom = exercise(owner.getId()); var shared = exercise(null);
        seed(owner.getId(), custom); seed(other.getId(), shared);
        var template = SplitTemplate.builder().name("Shared template").shortName("FULL_BODY").frequencyDays(3).difficulty("BEGINNER").build();
        entities.persist(template); entities.flush();
        service.delete(owner.getId(), "DELETE");
        assertThat(entities.find(User.class, owner.getId())).isNull();
        assertThat(entities.find(User.class, other.getId())).isNotNull();
        assertThat(entities.find(Exercise.class, custom.getId())).isNull();
        assertThat(entities.find(Exercise.class, shared.getId())).isNotNull();
        assertThat(entities.find(SplitTemplate.class, template.getId())).isNotNull();
        for (String table : List.of("historical_exercise_performances", "workout_sets", "workout_sessions", "personal_records", "split_day_exercises", "split_days", "user_splits", "personalized_plans", "meal_entries", "nutrition_targets", "body_measurements", "user_streaks", "ai_daily_usage")) {
            assertThat(count(table)).as(table).isEqualTo(1);
        }
        // The same email can start a fresh onboarding after deletion.
        var replacement = user("delete@example.test"); entities.flush();
        assertThat(replacement.getOnboardingComplete()).isFalse();
    }

    @Test void requiresExactConfirmationBeforeDeletingAnything() {
        var owner = user("confirm@example.test"); entities.flush();
        for (String value : Arrays.asList(null, "", "delete", "DELETE ")) {
            // A direct instance avoids marking this test's surrounding transaction rollback-only.
            assertThatThrownBy(() -> new AccountDeletionService(entities,
                    new org.springframework.beans.factory.support.DefaultListableBeanFactory()
                            .getBeanProvider(com.wellfitness.features.mcp.OAuthGrantService.class))
                    .delete(owner.getId(), value)).isInstanceOf(BadRequestException.class);
        }
        assertThat(entities.find(User.class, owner.getId())).isNotNull();
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DirtiesContext(methodMode = DirtiesContext.MethodMode.AFTER_METHOD)
    void persistenceFailureRollsBackEarlierDeletes() {
        var transaction = new TransactionTemplate(transactions);
        UUID owner = transaction.execute(status -> {
            var target = user("rollback@example.test");
            var other = user("rollback-other@example.test");
            var custom = exercise(target.getId());
            seed(target.getId(), custom);
            // An unexpected cross-account reference forces a constraint failure at
            // custom-exercise deletion, after the account's other rows were deleted.
            seed(other.getId(), custom);
            return target.getId();
        });
        assertThatThrownBy(() -> service.delete(owner, "DELETE")).isInstanceOf(RuntimeException.class);
        transaction.executeWithoutResult(status -> {
            entities.clear();
            assertThat(entities.find(User.class, owner)).isNotNull();
            assertThat(count("workout_sets")).isEqualTo(2);
            assertThat(count("meal_entries")).isEqualTo(2);
            assertThat(count("ai_daily_usage")).isEqualTo(2);
        });
    }
}
