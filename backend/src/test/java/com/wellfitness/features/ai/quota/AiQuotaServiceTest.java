package com.wellfitness.features.ai.quota;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AiQuotaServiceTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final AiQuotaLedger ledger = mock(AiQuotaLedger.class);
    private final AiQuotaProperties properties = new AiQuotaProperties();
    private final UUID owner = UUID.randomUUID();
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-08T23:59:59Z"), ZoneOffset.UTC);
    private AiQuotaService quota;

    @BeforeEach
    void setup() {
        quota = new AiQuotaService(ledger, properties, mapper, clock);
        when(ledger.reserve(any(), any(), any(), anyBoolean(), anyLong(), anyInt()))
                .thenAnswer(call -> new AiQuotaLedger.Reservation(call.getArgument(0), call.getArgument(1),
                        (long) call.getArgument(4) + (int) call.getArgument(5), call.getArgument(5)));
    }

    private Map<String, Object> body() { return Map.of("input", "Hello", "max_output_tokens", 2400); }

    @Test
    void usageSuppliesServerTimeAndNextResetWithoutReservingTokens() {
        when(ledger.snapshot(owner, LocalDate.of(2026, 12, 8)))
                .thenReturn(new AiQuotaLedger.Snapshot(10, 3, 7, 25000, 18000));
        var usage = quota.usage(owner);
        assertThat(usage.remainingActions()).isEqualTo(7);
        assertThat(usage.serverNow()).isEqualTo(clock.instant());
        assertThat(usage.resetAt()).isEqualTo(Instant.parse("2026-12-09T00:00:00Z"));
        verify(ledger, never()).reserve(any(), any(), any(), anyBoolean(), anyLong(), anyInt());
    }

    private JsonNode response(String status, int input, int output) {
        var response = mapper.createObjectNode().put("status", status);
        response.putObject("usage").put("input_tokens", input).put("output_tokens", output)
                .putObject("output_tokens_details").put("reasoning_tokens", 50);
        return response;
    }

    @Test
    void countsEveryToolRoundButOnlyOneUserActionAndDoesNotDoubleCountReasoning() {
        var session = quota.start(owner);
        session.execute(body(), request -> response("completed", 100, 200));
        session.execute(body(), request -> response("completed", 150, 300));
        var first = ArgumentCaptor.forClass(Boolean.class);
        verify(ledger, times(2)).reserve(eq(owner), eq(LocalDate.of(2026, 12, 8)),
                eq(Instant.parse("2026-12-09T00:00:00Z")), first.capture(), anyLong(), eq(2400));
        assertThat(first.getAllValues()).containsExactly(true, false);
        verify(ledger).settle(any(), eq(100L), eq(200L));
        verify(ledger).settle(any(), eq(150L), eq(300L));
    }

    @Test
    void dailyRejectionNeverCallsProvider() {
        when(ledger.reserve(any(), any(), any(), anyBoolean(), anyLong(), anyInt()))
                .thenThrow(AiQuotaException.daily(Instant.parse("2026-12-09T00:00:00Z")));
        var calls = new AtomicInteger();
        assertThatThrownBy(() -> quota.start(owner).execute(body(), request -> {
            calls.incrementAndGet(); return response("completed", 1, 1);
        })).isInstanceOf(AiQuotaException.class);
        assertThat(calls).hasValue(0);
        verify(ledger, never()).settle(any(), any(), any());
    }

    @Test
    void timeoutOrMissingUsageKeepsFullReservationAndDoesNotRetry() {
        Function<Map<String, Object>, JsonNode> send = mock(Function.class);
        when(send.apply(any())).thenThrow(new IllegalStateException("timeout"));
        assertThatThrownBy(() -> quota.start(owner).execute(body(), send)).hasMessage("timeout");
        verify(send).apply(any());
        verify(ledger).settle(any(), isNull(), isNull());
        quota.start(owner).execute(body(), request -> mapper.createObjectNode().put("status", "completed"));
        verify(ledger, times(2)).settle(any(), isNull(), isNull());
    }

    @Test
    void incompleteOutputIsChargedBeforeReturningSpecificError() {
        var incomplete = response("incomplete", 100, 2400);
        ((com.fasterxml.jackson.databind.node.ObjectNode) incomplete).putObject("incomplete_details")
                .put("reason", "max_output_tokens");
        assertThatThrownBy(() -> quota.start(owner).execute(body(), request -> incomplete))
                .isInstanceOfSatisfying(AiQuotaException.class, ex -> assertThat(ex.getCode()).isEqualTo("AI_OUTPUT_LIMIT"));
        verify(ledger).settle(any(), eq(100L), eq(2400L));
    }

    @Test
    void appliesReservedOutputCapAndRejectsOversizedInputBeforeProvider() {
        when(ledger.reserve(any(), any(), any(), anyBoolean(), anyLong(), anyInt()))
                .thenReturn(new AiQuotaLedger.Reservation(owner, LocalDate.of(2026, 12, 8), 2000, 500));
        quota.start(owner).execute(body(), request -> {
            assertThat(request.get("max_output_tokens")).isEqualTo(500);
            return response("completed", 100, 500);
        });
        clearInvocations(ledger);
        properties.setMaxRequestBytes(2);
        assertThatThrownBy(() -> quota.start(owner).execute(body(), request -> fail("Must not call provider")))
                .isInstanceOf(AiQuotaException.class);
        verifyNoInteractions(ledger);
    }

    @Test
    void actionBudgetStopsFurtherCallsAndNewUtcDayGetsNewCounter() {
        properties.setActionTokens(4000);
        var session = quota.start(owner);
        session.execute(body(), request -> response("completed", 1500, 2000));
        assertThatThrownBy(() -> session.execute(body(), request -> fail("Must not call provider")))
                .isInstanceOfSatisfying(AiQuotaException.class, ex -> assertThat(ex.getCode()).isEqualTo("AI_QUESTION_LIMIT"));
        verify(ledger, times(1)).reserve(any(), any(), any(), anyBoolean(), anyLong(), anyInt());
        var tomorrow = new AiQuotaService(ledger, properties, mapper,
                Clock.fixed(Instant.parse("2026-12-09T00:00:00Z"), ZoneOffset.UTC));
        tomorrow.start(owner).execute(body(), request -> response("completed", 1, 1));
        verify(ledger).reserve(eq(owner), eq(LocalDate.of(2026, 12, 9)),
                eq(Instant.parse("2026-12-10T00:00:00Z")), eq(true), anyLong(), anyInt());
    }

    @Test
    void optionalUsResetTimezoneUsesRealMidnightAcrossDaylightSavingChange() {
        properties.setTimezone(java.time.ZoneId.of("America/Los_Angeles"));
        var localQuota = new AiQuotaService(ledger, properties, mapper,
                Clock.fixed(Instant.parse("2026-03-08T08:01:00Z"), ZoneOffset.UTC));
        localQuota.start(owner).execute(body(), request -> response("completed", 1, 1));
        verify(ledger).reserve(eq(owner), eq(LocalDate.of(2026, 3, 8)),
                eq(Instant.parse("2026-03-09T07:00:00Z")), eq(true), anyLong(), anyInt());
    }
}
