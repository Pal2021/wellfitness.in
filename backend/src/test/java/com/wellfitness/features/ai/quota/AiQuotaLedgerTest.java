package com.wellfitness.features.ai.quota;

import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.auth.entity.User;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;

@DataJpaTest(properties = "spring.jpa.show-sql=false")
@Import({AiQuotaLedger.class, AiQuotaProperties.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class AiQuotaLedgerTest {
    @Autowired AiQuotaLedger ledger;
    @Autowired AiQuotaProperties properties;
    @Autowired UserRepository users;
    @Autowired EntityManager entities;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;
    private UUID owner;
    private final LocalDate day = LocalDate.of(2026, 12, 8);
    private final Instant resetAt = Instant.parse("2026-12-09T00:00:00Z");

    @BeforeEach
    void setup() {
        properties.setDailyActions(10);
        properties.setDailyTokens(25000);
        owner = users.saveAndFlush(User.builder().name("Quota test").email(UUID.randomUUID() + "@example.test").build()).getId();
    }

    private AiDailyUsage usage() {
        return new TransactionTemplate(transactions).execute(status ->
                entities.find(AiDailyUsage.class, AiDailyUsage.key(owner, day)));
    }

    @Test
    void readingUsageDoesNotConsumeAllowanceAndIncludesInFlightAndUnknownTokens() {
        var initial = ledger.snapshot(owner, day);
        assertThat(initial.remainingActions()).isEqualTo(10);
        assertThat(initial.remainingTokens()).isEqualTo(25000);
        assertThat(usage()).isNull();
        var reservation = ledger.reserve(owner, day, resetAt, true, 2000, 2400);
        assertThat(ledger.snapshot(owner, day).remainingActions()).isEqualTo(9);
        assertThat(ledger.snapshot(owner, day).remainingTokens()).isEqualTo(20600);
        ledger.settle(reservation, null, null);
        assertThat(ledger.snapshot(owner, day).remainingTokens()).isEqualTo(20600);
        assertThat(ledger.snapshot(UUID.randomUUID(), day).remainingActions()).isEqualTo(10);
        assertThat(ledger.snapshot(owner, day.plusDays(1)).remainingTokens()).isEqualTo(25000);
        assertThat(usage().getActions()).isEqualTo(1);
    }

    @Test
    void reservationsSurviveTransactionsAndActualUsageReleasesUnusedTokens() {
        var reservation = ledger.reserve(owner, day, resetAt, true, 2000, 2400);
        assertThat(usage().getReservedTokens()).isEqualTo(4400);
        ledger.settle(reservation, 1000L, 300L);
        var reloaded = usage();
        assertThat(reloaded.getActions()).isEqualTo(1);
        assertThat(reloaded.getInputTokens()).isEqualTo(1000);
        assertThat(reloaded.getOutputTokens()).isEqualTo(300);
        assertThat(reloaded.getReservedTokens()).isZero();
        var unknown = ledger.reserve(owner, day, resetAt, false, 2000, 2400);
        ledger.settle(unknown, null, null);
        assertThat(usage().getEstimatedTokens()).isEqualTo(4400);
        assertThat(usage().getActions()).isEqualTo(1);
    }

    @Test
    void dailyTokenBudgetShrinksOutputAndCannotBeReusedWhileInFlight() {
        properties.setDailyTokens(3000);
        var reservation = ledger.reserve(owner, day, resetAt, true, 2000, 2400);
        assertThat(reservation.outputTokens()).isEqualTo(1000);
        assertThatThrownBy(() -> ledger.reserve(owner, day, resetAt, true, 1, 128))
                .isInstanceOf(AiQuotaException.class);
        ledger.settle(reservation, 2000L, 1000L);
        assertThatThrownBy(() -> ledger.reserve(owner, day, resetAt, true, 1, 128))
                .isInstanceOf(AiQuotaException.class);
    }

    @Test
    void unlimitedReservationsBypassDailyCapsButContinueRecordingActionsAndTokens() {
        properties.setDailyActions(1);
        properties.setDailyTokens(138);
        var initial = ledger.reserve(owner, day, resetAt, true, 10, 128);
        ledger.settle(initial, 10L, 128L);

        var unlimited = ledger.reserve(owner, day, resetAt, true, 10, 128, true);
        assertThat(unlimited.outputTokens()).isEqualTo(128);
        assertThat(usage().getActions()).isEqualTo(2);
        assertThat(usage().getReservedTokens()).isEqualTo(138);
        ledger.settle(unlimited, 10L, 128L);

        assertThat(usage().getInputTokens()).isEqualTo(20);
        assertThat(usage().getOutputTokens()).isEqualTo(256);
        assertThat(ledger.snapshot(owner, day).usedActions()).isEqualTo(2);
        assertThat(ledger.snapshot(owner, day).remainingTokens()).isZero();
        assertThatThrownBy(() -> ledger.reserve(owner, day, resetAt, true, 1, 128))
                .isInstanceOf(AiQuotaException.class);
    }

    @Test
    void usersAndDaysAreIndependentAndKnownOverspendIsStillRecorded() {
        properties.setDailyActions(1);
        var reservation = ledger.reserve(owner, day, resetAt, true, 1, 128);
        ledger.settle(reservation, 26000L, 128L);
        assertThat(usage().getInputTokens()).isEqualTo(26000);
        assertThatThrownBy(() -> ledger.reserve(owner, day, resetAt, true, 1, 128)).isInstanceOf(AiQuotaException.class);
        assertThat(ledger.reserve(owner, day.plusDays(1), resetAt.plusSeconds(86400), true, 1, 128)).isNotNull();
        UUID other = users.saveAndFlush(User.builder().name("Other").email(UUID.randomUUID() + "@example.test").build()).getId();
        assertThat(ledger.reserve(other, day, resetAt, true, 1, 128)).isNotNull();
    }

    @ParameterizedTest
    @CsvSource({"3,25000", "10,414"})
    void concurrentFirstRequestsCannotExceedActionOrTokenLimit(int actions, long tokens) throws Exception {
        properties.setDailyActions(actions);
        properties.setDailyTokens(tokens);
        var pool = Executors.newFixedThreadPool(8);
        var start = new CountDownLatch(1);
        try {
            var results = new ArrayList<Future<Boolean>>();
            for (int i = 0; i < 8; i++) results.add(pool.submit(() -> {
                start.await();
                try { ledger.reserve(owner, day, resetAt, true, 10, 128); return true; }
                catch (AiQuotaException ex) { return false; }
            }));
            start.countDown();
            int accepted = 0;
            for (var result : results) if (result.get(20, TimeUnit.SECONDS)) accepted++;
            assertThat(accepted).isEqualTo(3);
            assertThat(usage().getActions()).isEqualTo(3);
            assertThat(usage().getReservedTokens()).isEqualTo(3 * 138);
        } finally { pool.shutdownNow(); }
    }
}
