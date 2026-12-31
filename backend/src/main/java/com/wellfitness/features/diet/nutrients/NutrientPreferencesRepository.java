package com.wellfitness.features.diet.nutrients;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface NutrientPreferencesRepository extends JpaRepository<NutrientPreferences, UUID> {}
