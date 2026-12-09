package com.wellfitness.features.ai.quota;

import com.fasterxml.jackson.databind.ObjectMapper;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

public final class AiQuotaTestSupport {
    public static com.wellfitness.features.ai.AiFeatures features() {
        var features=new com.wellfitness.features.ai.AiFeatures();
        features.setEndpoint("https://fixture.openai.azure.com"); features.setDeployment("fixture"); features.setApiKey("fixture-not-a-secret");
        features.setEnabled(true); features.setCoachEnabled(true);
        features.setNutritionEstimationEnabled(true); features.setMealSuggestionsEnabled(true); features.setPlanEnhancementEnabled(true);
        return features;
    }
    private AiQuotaTestSupport() {}

    // Real metering code with an isolated ledger for provider request/parser tests.
    public static AiQuotaService create() {
        var ledger = mock(AiQuotaLedger.class);
        when(ledger.reserve(any(), any(), any(), anyBoolean(), anyLong(), anyInt()))
                .thenAnswer(call -> new AiQuotaLedger.Reservation(call.getArgument(0), call.getArgument(1),
                        (long) call.getArgument(4) + (int) call.getArgument(5), call.getArgument(5)));
        return new AiQuotaService(ledger, new AiQuotaProperties(), new ObjectMapper());
    }
}
