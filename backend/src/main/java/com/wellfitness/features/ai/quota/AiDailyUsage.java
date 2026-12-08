package com.wellfitness.features.ai.quota;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "ai_daily_usage", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "usage_date"}))
@Getter
@NoArgsConstructor
public class AiDailyUsage {
    @Id @Column(length = 47) private String id;
    @Column(name = "user_id", nullable = false, columnDefinition = "VARCHAR(36)") private UUID userId;
    @Column(name = "usage_date", nullable = false) private LocalDate usageDate;
    @Column(nullable = false) private int actions;
    @Column(name = "input_tokens", nullable = false) private long inputTokens;
    @Column(name = "output_tokens", nullable = false) private long outputTokens;
    @Column(name = "estimated_tokens", nullable = false) private long estimatedTokens;
    @Column(name = "reserved_tokens", nullable = false) private long reservedTokens;

    AiDailyUsage(UUID userId, LocalDate date) {
        this.id = key(userId, date);
        this.userId = userId;
        this.usageDate = date;
    }

    static String key(UUID userId, LocalDate date) { return userId + ":" + date; }
    long committed() { return inputTokens + outputTokens + estimatedTokens + reservedTokens; }

    void reserve(long tokens, boolean firstCall) {
        reservedTokens += tokens;
        if (firstCall) actions++;
    }

    void settle(long reservation, Long input, Long output) {
        reservedTokens -= reservation;
        if (input == null || output == null) estimatedTokens += reservation;
        else {
            inputTokens += input;
            outputTokens += output;
        }
    }
}
