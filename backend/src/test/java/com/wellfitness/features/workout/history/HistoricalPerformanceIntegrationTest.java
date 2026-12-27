package com.wellfitness.features.workout.history;

import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.pr.*;
import com.wellfitness.features.pr.entity.PersonalRecord;
import com.wellfitness.features.workout.WorkoutSessionRepository;
import com.wellfitness.features.workout.WorkoutSetRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

@DataJpaTest(properties = "spring.jpa.show-sql=false")
@Import({HistoricalPerformanceService.class, PersonalRecordQueryService.class, PRDetectionService.class})
class HistoricalPerformanceIntegrationTest {
    @Autowired EntityManager entities;
    @Autowired HistoricalExercisePerformanceRepository performances;
    @Autowired HistoricalPerformanceService historical;
    @Autowired PersonalRecordQueryService prs;
    @Autowired PersonalRecordRepository live;
    @Autowired PRDetectionService detection;
    @Autowired WorkoutSessionRepository sessions;
    @Autowired WorkoutSetRepository sets;

    private UUID owner() {
        var user = User.builder().name("History fixture").email(UUID.randomUUID()+"@example.test").build();
        entities.persist(user);
        return user.getId();
    }
    private Exercise exercise(String name, String equipment) {
        var e = Exercise.builder().name(name).equipment(equipment).difficulty("").muscleGroup("CHEST").build();
        entities.persist(e); return e;
    }
    private HistoricalExercisePerformance row(UUID owner, Exercise exercise, String original, String weight,
            int reps, WeightConvention convention, String key) {
        var row = HistoricalExercisePerformance.builder().userId(owner).exerciseId(exercise == null ? null : exercise.getId())
                .originalExerciseName(original).weightKg(new BigDecimal(weight)).reps(reps)
                .bodyweight(convention == WeightConvention.BODYWEIGHT).weightConvention(convention).sourceKey(key).build();
        entities.persist(row); return row;
    }
    private PersonalRecord live(UUID owner, Exercise exercise, String weight, int reps) {
        var r = PersonalRecord.builder().userId(owner).exerciseId(exercise.getId()).exerciseName(exercise.getName())
                .weightKg(new BigDecimal(weight)).reps(reps)
                .estimated1rm(HistoricalPerformanceService.estimated1rm(new BigDecimal(weight), reps))
                .achievedAt(LocalDateTime.of(2026,1,20,10,0)).build();
        entities.persist(r); return r;
    }

    @Test void preservesRepeatedObservationsAndNullableIdentityDateWithoutCreatingDatedData() {
        var owner = owner();
        row(owner, null, "Preacher curl", "20", 8, WeightConvention.UNKNOWN, "source:1");
        row(owner, null, "Preacher curl", "20", 8, WeightConvention.UNKNOWN, "source:2");
        entities.flush(); entities.clear();
        var result = performances.findByUserIdOrderBySourceKeyAsc(owner);
        assertThat(result).hasSize(2).allSatisfy(r -> {
            assertThat(r.getPerformedAt()).isNull(); assertThat(r.getExerciseId()).isNull();
            assertThat(r.getImportedAt()).isNotNull();
        });
        assertThat(sessions.count()).isZero(); assertThat(sets.count()).isZero(); assertThat(live.count()).isZero();
        // Unknown load semantics remain preserved raw data, not invented comparable PRs.
        assertThat(prs.getAll(owner)).isEmpty();
        row(owner, null, "Overhead cable", "20", 9, WeightConvention.MACHINE_STACK, "cable:1");
        assertThat(prs.getAll(owner)).singleElement().satisfies(r -> {
            assertThat(r.achievedAt()).isNull(); assertThat(r.source()).isEqualTo("HISTORICAL");
            assertThat(r.exerciseName()).isEqualTo("Overhead cable");
        });
    }

    @Test void sourceKeysAreUniquePerUserButIndependentBetweenUsers() {
        var owner = owner(); var other = owner();
        row(owner, null, "Original", "20", 8, WeightConvention.UNKNOWN, "same-key");
        row(other, null, "Original", "20", 8, WeightConvention.UNKNOWN, "same-key");
        entities.flush();
        assertThat(performances.findByUserIdOrderBySourceKeyAsc(owner)).hasSize(1);
        row(owner, null, "Original", "20", 8, WeightConvention.UNKNOWN, "same-key");
        assertThatThrownBy(entities::flush).isInstanceOf(RuntimeException.class);
    }

    @Test void mergesCompatibleBestsWithoutMutatingLivePrDatesAndKeepsIncompatibleLoadsSeparate() {
        var owner = owner(); var db = exercise("DB press", "DUMBBELL"); var bar = exercise("Barbell press", "BARBELL");
        var dbPr = live(owner, db, "20", 8); live(owner, bar, "60", 8);
        row(owner, db, "Original DB press", "25", 8, WeightConvention.DUMBBELL_PER_HAND, "db:1");
        row(owner, bar, "Original barbell", "70", 8, WeightConvention.BARBELL_PLATES_ONLY, "bar:1");
        var result = prs.getAll(owner);
        assertThat(result).hasSize(3);
        assertThat(result.stream().filter(r -> db.getId().equals(r.exerciseId()))).singleElement().satisfies(r -> {
            assertThat(r.source()).isEqualTo("HISTORICAL"); assertThat(r.achievedAt()).isNull();
            assertThat(r.weightKg()).isEqualByComparingTo("25");
        });
        assertThat(result.stream().filter(r -> bar.getId().equals(r.exerciseId()))).hasSize(2);
        assertThat(live.findById(dbPr.getId()).orElseThrow().getAchievedAt()).isEqualTo(LocalDateTime.of(2026,1,20,10,0));
        dbPr.setWeightKg(new BigDecimal("30")); dbPr.setEstimated1rm(HistoricalPerformanceService.estimated1rm(new BigDecimal("30"), 8));
        assertThat(prs.getAll(owner).stream().filter(r -> db.getId().equals(r.exerciseId()))).singleElement()
                .satisfies(r -> assertThat(r.source()).isEqualTo("WORKOUT"));
        assertThat(live.count()).isEqualTo(2);
    }

    @Test void scopeAndConventionsControlFallbackAndImportOrderIsNeverChronology() {
        var owner = owner(); var other = owner(); var db = exercise("DB curl", "DUMBBELL"); var bar = exercise("Barbell curl", "BARBELL");
        row(other, db, "DB", "99", 10, WeightConvention.DUMBBELL_PER_HAND, "other");
        row(owner, db, "DB", "25", 8, WeightConvention.DUMBBELL_PER_HAND, "a-best");
        row(owner, db, "DB", "20", 8, WeightConvention.DUMBBELL_PER_HAND, "z-later-import");
        row(owner, db, "DB", "90", 8, WeightConvention.TOTAL_LOAD, "incompatible");
        row(owner, bar, "Bar", "40", 8, WeightConvention.BARBELL_PLATES_ONLY, "bar");
        assertThat(historical.baseline(owner, db.getId(), false)).get().satisfies(r -> assertThat(r.getWeightKg()).isEqualByComparingTo("25"));
        assertThat(historical.baseline(owner, bar.getId(), false)).isEmpty();
        assertThat(historical.compatibleForExercise(owner, db.getId())).extracting(HistoricalExercisePerformance::getSourceKey)
                .containsExactly("a-best", "z-later-import");
        assertThat(historical.compatibleForExercise(owner, bar.getId())).isEmpty();
        assertThat(historical.compatibleForExercise(other, db.getId())).extracting(HistoricalExercisePerformance::getSourceKey)
                .containsExactly("other");
        assertThat(historical.baseline(other, bar.getId(), false)).isEmpty();
        assertThat(historical.baseline(owner, UUID.randomUUID(), false)).isEmpty();
    }

    @Test void bodyweightBestsUseRepetitionsAndNeverAnInventedBodyMass() {
        var owner = owner(); var pullup = exercise("Pull-up", "BODYWEIGHT");
        row(owner, pullup, "Pull-ups", "0", 9, WeightConvention.BODYWEIGHT, "pull:1");
        row(owner, pullup, "Pull-ups", "0", 13, WeightConvention.BODYWEIGHT, "pull:2");
        assertThat(prs.getAll(owner)).singleElement().satisfies(r -> {
            assertThat(r.bodyweight()).isTrue(); assertThat(r.reps()).isEqualTo(13);
            assertThat(r.estimated1rm()).isNull(); assertThat(r.achievedAt()).isNull();
        });
        assertThat(historical.baseline(owner, pullup.getId(), true)).isPresent();
        assertThat(historical.baseline(owner, pullup.getId(), false)).isEmpty();
    }

    @Test void liveDatesWinTiesAndUndatedSerializationStaysNull() throws Exception {
        var owner = owner(); var machine = exercise("Press", "MACHINE");
        live(owner, machine, "50", 8);
        row(owner, machine, "Original Press", "50", 8, WeightConvention.MACHINE_STACK, "machine");
        assertThat(prs.getAll(owner)).singleElement().satisfies(r -> assertThat(r.source()).isEqualTo("WORKOUT"));
        row(owner, null, "Overhead rope", "30", 13, WeightConvention.MACHINE_STACK, "unresolved");
        var response = new PRController(prs).getAllPRs(User.builder().id(owner).build()).getBody();
        var json = new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules().valueToTree(response);
        var undated = json.get("data").get(1);
        assertThat(undated.get("achievedAt").isNull()).isTrue();
        assertThat(undated.get("source").asText()).isEqualTo("HISTORICAL");
    }

    @Test void newLiveSetsMustBeatCompatibleHistoricalBestToShowAPrBanner() {
        var owner = owner(); var db = exercise("DB curl", "DUMBBELL");
        row(owner, db, "DB curl", "25", 8, WeightConvention.DUMBBELL_PER_HAND, "db-best");
        assertThat(detection.checkAndUpdatePR(owner, db.getId(), db.getName(), new BigDecimal("20"), 8, UUID.randomUUID())).isFalse();
        assertThat(live.findByUserIdAndExerciseId(owner, db.getId())).get().satisfies(r -> assertThat(r.getAchievedAt()).isNotNull());
        assertThat(detection.checkAndUpdatePR(owner, db.getId(), db.getName(), new BigDecimal("30"), 8, UUID.randomUUID())).isTrue();
        assertThat(prs.getAll(owner)).singleElement().satisfies(r -> assertThat(r.source()).isEqualTo("WORKOUT"));
    }
}
