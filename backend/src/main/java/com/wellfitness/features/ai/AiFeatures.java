package com.wellfitness.features.ai;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;
import java.net.URI;

@Component
@ConfigurationProperties(prefix = "app.ai.features")
@Getter @Setter
public class AiFeatures {
    private boolean enabled;
    private boolean coachEnabled;
    private boolean nutritionEstimationEnabled;
    private boolean mealSuggestionsEnabled;
    private boolean planEnhancementEnabled;
    @Value("${AZURE_OPENAI_ENDPOINT:}") private String endpoint = "";
    @Value("${AZURE_OPENAI_DEPLOYMENT:${AZURE_OPENAI_DEPLOYMENT_NAME:}}") private String deployment = "";
    @Value("${AZURE_OPENAI_API_KEY:}") private String apiKey = "";

    public boolean isProviderConfigured() {
        if (!configured(endpoint) || !configured(deployment) || !configured(apiKey)) return false;
        try {
            var uri=URI.create(endpoint.trim());
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null && uri.getQuery()==null;
        } catch (IllegalArgumentException ex) { return false; }
    }
    private boolean configured(String value) {
        return value!=null && !value.isBlank() && !value.toUpperCase(java.util.Locale.ROOT).contains("YOUR-");
    }

    public Availability availability() {
        boolean ready=enabled && isProviderConfigured();
        return new Availability(enabled, ready && coachEnabled, ready && nutritionEstimationEnabled,
                ready && mealSuggestionsEnabled, ready && planEnhancementEnabled);
    }
    public void require(boolean feature) {
        if (!enabled || !feature) throw new AiDisabledException();
        if (!isProviderConfigured()) throw new CoachUnavailableException();
    }
    public record Availability(boolean enabled, boolean coach, boolean nutritionEstimation,
                               boolean mealSuggestions, boolean planEnhancement) {}
}
