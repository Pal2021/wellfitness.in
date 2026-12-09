package com.wellfitness.features.planning;

import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

@Component @ConfigurationProperties(prefix="app.planning") @Validated @Getter @Setter
public class PlanningRules {
    @NotBlank @Size(max=64) private String version="smart-plan-1.0";
    @Min(18) private int minimumAge=18;
    @Max(100) @Min(18) private int maximumAge=78;
    @DecimalMin("1.0") @DecimalMax("2.5") private double sedentaryFactor=1.2;
    @DecimalMin("1.0") @DecimalMax("2.5") private double lightFactor=1.375;
    @DecimalMin("1.0") @DecimalMax("2.5") private double moderateFactor=1.55;
    @DecimalMin("1.0") @DecimalMax("2.5") private double veryActiveFactor=1.725;
    @DecimalMin("0") @DecimalMax("0.2") private double lossFraction=0.15;
    @DecimalMin("0") @DecimalMax("0.15") private double gainFraction=0.08;
    @Min(1200) private int minimumCalories=1600;
    @Max(10000) @Min(1600) private int maximumCalories=5000;
    @DecimalMin("0.1") @DecimalMax("2.0") private double proteinPerKg=1.6;
    @DecimalMin("0.20") @DecimalMax("0.35") private double fatFraction=0.3;
    @DecimalMin("0.1") @DecimalMax("0.9") private double maximumLossKgPerWeek=0.75;
    @Min(1) @Max(50) private int macroToleranceCalories=10;
}
