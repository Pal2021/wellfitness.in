package com.wellfitness.features.diet.nutrients;

import jakarta.persistence.*;
import lombok.*;
import java.util.*;

@Entity @Table(name = "nutrient_preferences") @Getter @Setter @NoArgsConstructor
public class NutrientPreferences {
    @com.fasterxml.jackson.annotation.JsonIgnore
    @Id @Column(name = "user_id", columnDefinition = "VARCHAR(36)") private UUID userId;
    private Integer age;
    @Column(name = "reference_sex", nullable = false, length = 16) private String referenceSex;
    @Column(name = "reference_standard", nullable = false, length = 24) private String referenceStandard;
    @Column(name = "life_stage", nullable = false, length = 40) private String lifeStage;
    @Column(name = "food_suggestions_enabled", nullable = false) private boolean foodSuggestionsEnabled;
    @Convert(converter = NutrientConverter.class)
    @Column(name = "overrides_json", columnDefinition = "LONGTEXT")
    private Map<Nutrient, NutrientValue> overrides = new LinkedHashMap<>();
    @Column(name = "reference_version", nullable = false, length = 64) private String referenceVersion;
}
