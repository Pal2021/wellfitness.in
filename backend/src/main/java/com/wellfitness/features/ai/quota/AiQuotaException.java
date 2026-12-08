package com.wellfitness.features.ai.quota;

import lombok.Getter;
import org.springframework.http.HttpStatus;

import java.time.Instant;

@Getter
public class AiQuotaException extends RuntimeException {
    private final String code;
    private final HttpStatus status;
    private final Instant resetAt;

    public AiQuotaException(String code, String message, HttpStatus status, Instant resetAt) {
        super(message);
        this.code = code;
        this.status = status;
        this.resetAt = resetAt;
    }

    public static AiQuotaException daily(Instant resetAt) {
        return new AiQuotaException("AI_DAILY_LIMIT", "Your daily AI allowance is exhausted or reserved by requests in progress.",
                HttpStatus.TOO_MANY_REQUESTS, resetAt);
    }

    public static AiQuotaException question() {
        return new AiQuotaException("AI_QUESTION_LIMIT", "This question needs more AI allowance than is available. Start a new conversation or ask a shorter question.",
                HttpStatus.UNPROCESSABLE_ENTITY, null);
    }
}
