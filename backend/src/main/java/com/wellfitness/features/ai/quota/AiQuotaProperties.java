package com.wellfitness.features.ai.quota;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

import java.time.ZoneId;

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
}
