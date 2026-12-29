package com.wellfitness.features.profile;

import com.wellfitness.features.profile.entity.BodyMeasurement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BodyMeasurementRepository extends JpaRepository<BodyMeasurement, UUID> {
    org.springframework.data.domain.Slice<BodyMeasurement> findByUserIdAndWeightKgIsNotNullAndLoggedDateBetween(
            UUID userId, LocalDate start, LocalDate end, org.springframework.data.domain.Pageable page);
    Optional<BodyMeasurement> findFirstByUserIdAndWeightKgIsNotNullOrderByLoggedDateAsc(UUID userId);
    Optional<BodyMeasurement> findFirstByUserIdAndWeightKgIsNotNullOrderByLoggedDateDesc(UUID userId);
    Optional<BodyMeasurement> findByUserIdAndLoggedDate(UUID userId, LocalDate loggedDate);
    List<BodyMeasurement> findByUserIdAndLoggedDateBetweenOrderByLoggedDateAsc(
            UUID userId, LocalDate startDate, LocalDate endDate);
    boolean existsByUserId(UUID userId);
    List<BodyMeasurement> findByUserIdAndWeightKgIsNotNullOrderByLoggedDateAsc(UUID userId);
    Optional<BodyMeasurement> findByIdAndUserId(UUID id, UUID userId);
}
