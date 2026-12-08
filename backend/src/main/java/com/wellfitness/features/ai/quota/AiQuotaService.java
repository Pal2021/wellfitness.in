package com.wellfitness.features.ai.quota;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

@Service
public class AiQuotaService {
    private final AiQuotaLedger ledger;
    private final AiQuotaProperties properties;
    private final ObjectMapper mapper;
    private final Clock clock;

    @Autowired
    public AiQuotaService(AiQuotaLedger ledger, AiQuotaProperties properties, ObjectMapper mapper) {
        this(ledger, properties, mapper, Clock.systemUTC());
    }

    AiQuotaService(AiQuotaLedger ledger, AiQuotaProperties properties, ObjectMapper mapper, Clock clock) {
        this.ledger = ledger;
        this.properties = properties;
        this.mapper = mapper;
        this.clock = clock;
    }

    public Session start(UUID userId) { return new Session(userId); }
    public int coachOutputTokens() { return properties.getCoachOutputTokens(); }
    public int dietOutputTokens() { return properties.getDietOutputTokens(); }

    public AiUsageController.Usage usage(UUID userId) {
        var now = clock.instant();
        var today = now.atZone(properties.getTimezone()).toLocalDate();
        var snapshot = ledger.snapshot(userId, today);
        return new AiUsageController.Usage(snapshot.dailyActions(), snapshot.usedActions(),
                snapshot.remainingActions(), snapshot.dailyTokens(), snapshot.remainingTokens(),
                today.plusDays(1).atStartOfDay(properties.getTimezone()).toInstant(), now);
    }

    public class Session {
        private final UUID userId;
        // Attribute every tool round to the day on which the user action started.
        private final LocalDate day = LocalDate.now(clock.withZone(properties.getTimezone()));
        private boolean started;
        private long charged;

        private Session(UUID userId) { this.userId = userId; }

        public JsonNode execute(Map<String, Object> body, Function<Map<String, Object>, JsonNode> send) {
            final long inputEstimate;
            try {
                int bytes = mapper.writeValueAsBytes(body).length;
                if (bytes > properties.getMaxRequestBytes()) throw AiQuotaException.question();
                // Conservative text-byte estimate, not a model-specific tokenizer.
                // Actual provider usage always replaces it when available.
                inputEstimate = (long) bytes + properties.getInputOverheadTokens();
            } catch (JsonProcessingException ex) {
                throw new IllegalStateException("Cannot serialize AI request", ex);
            }
            int requestedOutput = ((Number) body.get("max_output_tokens")).intValue();
            long actionOutput = properties.getActionTokens() - charged - inputEstimate;
            if (actionOutput < Math.min(128, requestedOutput)) throw AiQuotaException.question();
            requestedOutput = (int) Math.min(requestedOutput, actionOutput);
            var resetAt = day.plusDays(1).atStartOfDay(properties.getTimezone()).toInstant();
            var reservation = ledger.reserve(userId, day, resetAt, !started, inputEstimate, requestedOutput);
            started = true;
            var request = new LinkedHashMap<>(body);
            request.put("max_output_tokens", reservation.outputTokens());
            JsonNode response = null;
            try {
                response = send.apply(request);
            } finally {
                Long input = usage(response, "input_tokens");
                Long output = usage(response, "output_tokens");
                ledger.settle(reservation, input, output);
                charged += input == null || output == null ? reservation.tokens() : input + output;
            }
            if (response != null && "incomplete".equals(response.path("status").asText())
                    && "max_output_tokens".equals(response.path("incomplete_details").path("reason").asText())) {
                throw new AiQuotaException("AI_OUTPUT_LIMIT",
                        "The AI reached its response limit. Try a shorter or more specific question.",
                        HttpStatus.UNPROCESSABLE_ENTITY, null);
            }
            return response;
        }
    }

    private static Long usage(JsonNode response, String field) {
        if (response == null) return null;
        JsonNode value = response.path("usage").path(field);
        // Keep sums safely within long, even for malformed provider payloads.
        return value.isIntegralNumber() && value.canConvertToLong() && value.longValue() >= 0
                && value.longValue() <= Integer.MAX_VALUE ? value.longValue() : null;
    }
}
