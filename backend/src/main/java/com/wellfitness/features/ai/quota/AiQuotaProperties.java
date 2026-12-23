package com.wellfitness.features.ai.quota;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

@Component
@ConfigurationProperties(prefix = "app.ai.quota")
@Validated
@Getter
@Setter
public class AiQuotaProperties {
    @Min(1) private int dailyActions = 10;
    @Min(1) private long dailyTokens = 25000;
    @NotNull private ZoneId timezone = ZoneId.of("UTC");
    @Min(1) private int coachOutputTokens = 2400;
    @Min(1) private int dietOutputTokens = 1800;
    @Min(1) private long actionTokens = 16000;
    @Min(1) private int maxRequestBytes = 24000;
    @Min(1) private int inputOverheadTokens = 1024;
    private List<String> unlimitedUserEmails = new ArrayList<>();

    public boolean hasUnlimitedAccessFor(String email) {
        if (email == null || email.isBlank()) return false;
        return unlimitedUserEmails.stream().filter(allowed -> allowed != null && !allowed.isBlank())
                .anyMatch(allowed -> allowed.trim().equalsIgnoreCase(email.trim()));
    }
}
