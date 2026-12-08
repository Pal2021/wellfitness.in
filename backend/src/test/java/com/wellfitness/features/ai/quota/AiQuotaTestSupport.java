package com.wellfitness.features.ai.quota;

import com.fasterxml.jackson.databind.ObjectMapper;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

public final class AiQuotaTestSupport {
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
