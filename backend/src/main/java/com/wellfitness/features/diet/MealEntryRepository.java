package com.wellfitness.features.diet;

import com.wellfitness.features.diet.entity.MealEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MealEntryRepository extends JpaRepository<MealEntry, UUID> {
    org.springframework.data.domain.Slice<MealEntry> findByUserIdAndLoggedDateBetween(
            UUID userId, LocalDate start, LocalDate end, org.springframework.data.domain.Pageable page);

    @org.springframework.data.jpa.repository.Query("SELECT COUNT(m), SUM(m.calories), SUM(m.proteinGrams), " +
            "SUM(m.carbsGrams), SUM(m.fatGrams), SUM(CASE WHEN m.proteinGrams IS NULL OR m.carbsGrams IS NULL " +
            "OR m.fatGrams IS NULL THEN 1 ELSE 0 END) FROM MealEntry m " +
            "WHERE m.userId=:user AND m.loggedDate BETWEEN :start AND :end")
    List<Object[]> mcpTotals(@org.springframework.data.repository.query.Param("user") UUID user,
            @org.springframework.data.repository.query.Param("start") LocalDate start,
            @org.springframework.data.repository.query.Param("end") LocalDate end);
    List<MealEntry> findTop20ByUserIdOrderByLoggedDateDescCreatedAtDesc(UUID userId);
    List<MealEntry> findByUserIdAndLoggedDateOrderByCreatedAtAsc(UUID userId, LocalDate loggedDate);
    List<MealEntry> findByUserIdAndLoggedDateBetweenOrderByLoggedDateAscCreatedAtAsc(
            UUID userId, LocalDate startDate, LocalDate endDate);
    Optional<MealEntry> findByIdAndUserId(UUID id, UUID userId);
}
