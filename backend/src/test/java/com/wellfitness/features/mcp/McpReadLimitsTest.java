package com.wellfitness.features.mcp;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import java.time.*;
import java.util.Map;
import static org.assertj.core.api.Assertions.*;

class McpReadLimitsTest {
    @Test void validatesRangePageNumbersWeightsAndUnknownIdentityInputs() {
        var today = LocalDate.of(2027, 1, 1);
        var zone = ZoneId.of("UTC");
        assertThat(new McpInput(Map.of()).range(today, zone).start()).isEqualTo(today.minusDays(29));
        for (Map<String, Object> bad : java.util.List.<Map<String, Object>>of(Map.of("limit", 26), Map.of("page", 400),
                Map.of("limit", 1.2), Map.of("limit", "1"))) {
            assertThatThrownBy(() -> new McpInput(bad).paging()).isInstanceOf(IllegalArgumentException.class);
        }
        for (String date : java.util.List.of("2020-01-01", "2026-02-30", today.plusDays(1).toString()))
            assertThatThrownBy(() -> new McpInput(Map.of("start_date", date)).range(today, zone)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new McpInput(Map.of("user_id", "other")).only("page", "limit")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new McpInput(Map.of("current_weight_kg", -1)).weight()).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new McpInput(Map.of("include_undated", "true")).bool("include_undated", true)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void globalAndAccountLimitsAreIndependentAndResetEachMinute() {
        class MutableClock extends Clock {
            Instant now = Instant.parse("2026-01-01T00:00:00Z");
            public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
            public Clock withZone(java.time.ZoneId zone) { return this; }
            public Instant instant() { return now; }
        }
        var clock = new MutableClock();
        var limiter = new McpRequestLimits(2, 3, 1, clock);
        assertThat(limiter.allow("a")).isTrue(); assertThat(limiter.allow("a")).isTrue();
        assertThat(limiter.allow("a")).isFalse(); assertThat(limiter.allow("b")).isTrue();
        for (int i = 0; i < 3; i++) assertThat(limiter.allow(null)).isTrue();
        assertThat(limiter.allow(null)).isFalse();
        clock.now = clock.now.plusSeconds(60);
        assertThat(limiter.allow(null)).isTrue(); assertThat(limiter.allow("a")).isTrue();
        assertThat(limiter.enterTool()).isTrue(); assertThat(limiter.enterTool()).isFalse();
        limiter.leaveTool(); assertThat(limiter.enterTool()).isTrue(); limiter.leaveTool();
    }

    @Test void httpLimitReturns429AndRetryAfterBeforeDownstreamWork() throws Exception {
        var limiter = new McpRequestLimits(1, 1, 1, Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC));
        var filter = limiter.globalFilter();
        var first = new MockHttpServletResponse();
        filter.doFilter(new MockHttpServletRequest("POST", "/mcp"), first, (request, response) -> {});
        var second = new MockHttpServletResponse();
        filter.doFilter(new MockHttpServletRequest("POST", "/mcp"), second,
                (request, response) -> { throw new AssertionError("Rate-limited request reached downstream"); });
        assertThat(second.getStatus()).isEqualTo(429);
        assertThat(second.getHeader("Retry-After")).isEqualTo("60");
        assertThat(second.getContentAsString()).contains("mcp_rate_limited");
    }
}
