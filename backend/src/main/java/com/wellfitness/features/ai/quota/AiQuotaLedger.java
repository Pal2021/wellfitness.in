package com.wellfitness.features.ai.quota;

import com.wellfitness.features.auth.entity.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AiQuotaLedger {
    private final EntityManager entities;
    private final AiQuotaProperties properties;

    @Transactional(readOnly = true)
    public Snapshot snapshot(UUID userId, LocalDate day) {
        var usage = entities.find(AiDailyUsage.class, AiDailyUsage.key(userId, day));
        int actions = usage == null ? 0 : usage.getActions();
        long committed = usage == null ? 0 : usage.committed();
        return new Snapshot(properties.getDailyActions(), actions,
                Math.max(0, properties.getDailyActions() - actions), properties.getDailyTokens(),
                Math.max(0, properties.getDailyTokens() - committed));
    }

    // Lock the existing user row even when today's counter does not exist yet.
    // This serializes first-row creation and reservations across backend instances.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Reservation reserve(UUID userId, LocalDate day, Instant resetAt, boolean firstCall,
                               long inputEstimate, int requestedOutput) {
        return reserveInternal(userId, day, resetAt, firstCall, inputEstimate, requestedOutput, false);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Reservation reserve(UUID userId, LocalDate day, Instant resetAt, boolean firstCall,
                               long inputEstimate, int requestedOutput, boolean unlimited) {
        return reserveInternal(userId, day, resetAt, firstCall, inputEstimate, requestedOutput, unlimited);
    }

    private Reservation reserveInternal(UUID userId, LocalDate day, Instant resetAt, boolean firstCall,
                                        long inputEstimate, int requestedOutput, boolean unlimited) {
        lockUser(userId);
        var usage = entities.find(AiDailyUsage.class, AiDailyUsage.key(userId, day));
        if (usage == null) {
            usage = new AiDailyUsage(userId, day);
            entities.persist(usage);
        }
        if (!unlimited && firstCall && usage.getActions() >= properties.getDailyActions()) {
            throw AiQuotaException.daily(resetAt);
        }
        long availableOutput = properties.getDailyTokens() - usage.committed() - inputEstimate;
        if (!unlimited && availableOutput < Math.min(128, requestedOutput)) throw AiQuotaException.daily(resetAt);
        int output = unlimited ? requestedOutput : (int) Math.min(requestedOutput, availableOutput);
        long total = inputEstimate + output;
        usage.reserve(total, firstCall);
        return new Reservation(userId, day, total, output);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void settle(Reservation reservation, Long inputTokens, Long outputTokens) {
        lockUser(reservation.userId());
        var usage = entities.find(AiDailyUsage.class, AiDailyUsage.key(reservation.userId(), reservation.day()));
        if (usage == null || usage.getReservedTokens() < reservation.tokens()) {
            throw new IllegalStateException("AI quota reservation is missing");
        }
        usage.settle(reservation.tokens(), inputTokens, outputTokens);
    }

    private void lockUser(UUID userId) {
        if (userId == null || entities.find(User.class, userId, LockModeType.PESSIMISTIC_WRITE) == null) {
            throw new IllegalStateException("Authenticated AI user not found");
        }
    }

    public record Reservation(UUID userId, LocalDate day, long tokens, int outputTokens) {}
    public record Snapshot(int dailyActions, int usedActions, int remainingActions,
                           long dailyTokens, long remainingTokens) {}
}
