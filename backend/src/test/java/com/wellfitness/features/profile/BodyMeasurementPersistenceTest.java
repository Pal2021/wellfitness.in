package com.wellfitness.features.profile;

import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.auth.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
class BodyMeasurementPersistenceTest {
    @Autowired BodyMeasurementRepository measurements;
    @Autowired UserRepository users;

    @Test
    void recordsOneMeasurementPerDayAndKeepsUsersSeparated() {
        UUID owner = UUID.randomUUID();
        User user = User.builder().id(owner).bodyweightKg(new BigDecimal("80.0"))
                .heightCm(175).build();
        BodyMeasurementService service = new BodyMeasurementService(measurements, users);

        service.recordToday(user);
        user.setBodyweightKg(new BigDecimal("79.5"));
        service.recordToday(user);
        measurements.flush();

        var mine = measurements.findByUserIdAndLoggedDateBetweenOrderByLoggedDateAsc(
                owner, LocalDate.now().minusDays(1), LocalDate.now());
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).getWeightKg()).isEqualByComparingTo("79.5");
        assertThat(mine.get(0).getHeightCm()).isEqualTo(175);
        assertThat(measurements.existsByUserId(UUID.randomUUID())).isFalse();
    }

    @Test
    void editsAndDeletesDatedWeightWithoutErasingHeight() {
        User user = users.save(User.builder().name("Weight tester")
                .email(UUID.randomUUID() + "@example.test").heightCm(175).build());
        BodyMeasurementService service = new BodyMeasurementService(measurements, users);
        LocalDate yesterday = LocalDate.now().minusDays(1);
        var original = service.saveWeight(user, null, yesterday, new BigDecimal("80.0"));
        original.setHeightCm(175);
        measurements.saveAndFlush(original);

        service.saveWeight(user, original.getId(), LocalDate.now(), new BigDecimal("79.5"));
        measurements.flush();
        assertThat(measurements.findById(original.getId()).orElseThrow().getHeightCm()).isEqualTo(175);
        assertThat(measurements.findById(original.getId()).orElseThrow().getWeightKg()).isNull();
        var current = service.weightHistory(user.getId());
        assertThat(current).hasSize(1);
        assertThat(current.get(0).getWeightKg()).isEqualByComparingTo("79.5");
        assertThat(users.findById(user.getId()).orElseThrow().getBodyweightKg()).isEqualByComparingTo("79.5");

        service.deleteWeight(user, current.get(0).getId());
        measurements.flush();
        assertThat(service.weightHistory(user.getId())).isEmpty();
        assertThat(measurements.findById(original.getId()).orElseThrow().getHeightCm()).isEqualTo(175);
    }
}
