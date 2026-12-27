package com.wellfitness.features.profile;

import com.wellfitness.features.profile.entity.BodyMeasurement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BodyMeasurementRepository extends JpaRepository<BodyMeasurement, UUID> {
    Optional<BodyMeasurement> findByUserIdAndLoggedDate(UUID userId, LocalDate loggedDate);
    List<BodyMeasurement> findByUserIdAndLoggedDateBetweenOrderByLoggedDateAsc(
            UUID userId, LocalDate startDate, LocalDate endDate);
    boolean existsByUserId(UUID userId);
    List<BodyMeasurement> findByUserIdAndWeightKgIsNotNullOrderByLoggedDateAsc(UUID userId);
    Optional<BodyMeasurement> findByIdAndUserId(UUID id, UUID userId);
}
