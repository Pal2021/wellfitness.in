package com.wellfitness.features.planning;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface PersonalizedPlanRepository extends JpaRepository<PersonalizedPlan,UUID> {
    Optional<PersonalizedPlan> findByUserIdAndActiveTrue(UUID userId);
}
