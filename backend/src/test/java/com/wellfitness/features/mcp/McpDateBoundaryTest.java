package com.wellfitness.features.mcp;

import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.Map;
import static org.assertj.core.api.Assertions.*;

class McpDateBoundaryTest {
    @Test void writeAndReadValidationAgreeOnTheAccountCalendarDay() {
        for (var zone : new String[]{"Asia/Kolkata", "America/Los_Angeles", "Asia/Kathmandu", "UTC"}) {
            var timeZone = ZoneId.of(zone);
            for (var instant : new String[]{"2026-12-31T18:29:59.999Z", "2026-12-31T18:30:00Z", "2027-01-01T00:00:00Z", "2027-01-01T08:00:00Z"}) {
                var today = Instant.parse(instant).atZone(timeZone).toLocalDate();
                var input = new McpInput(Map.of("logged_date", today.toString()));
                assertThat(new McpWriteInput(input).date(today)).isEqualTo(today);
                var range = new McpInput(Map.of()).range(today, timeZone);
                assertThat(range.end()).isEqualTo(today);
                assertThat(range.start()).isEqualTo(today.minusDays(29));
                assertThat(new McpInput(Map.of("start_date", today.toString(), "end_date", today.toString())).range(today, timeZone).end()).isEqualTo(today);
                assertThatThrownBy(() -> new McpWriteInput(new McpInput(Map.of("logged_date", today.plusDays(1).toString()))).date(today))
                        .isInstanceOf(IllegalArgumentException.class);
                assertThatThrownBy(() -> new McpInput(Map.of("end_date", today.plusDays(1).toString())).range(today, timeZone))
                        .isInstanceOf(IllegalArgumentException.class);
            }
        }
    }

    @Test void calendarRangesConvertTimestampBoundsAndRespectDstWithoutChangingStoredDates() {
        var zone = ZoneId.of("America/New_York");
        for (var day : new LocalDate[]{LocalDate.of(2026,3,8), LocalDate.of(2026,11,1)}) {
            var range = new McpInput(Map.of("start_date",day.toString(),"end_date",day.toString())).range(day,zone);
            var start = range.startTime().atZone(ZoneId.systemDefault()).toInstant();
            var end = range.endTime().atZone(ZoneId.systemDefault()).toInstant();
            assertThat(start).isEqualTo(day.atStartOfDay(zone).toInstant());
            assertThat(end).isEqualTo(day.plusDays(1).atStartOfDay(zone).toInstant());
            assertThat(Duration.between(start,end).toHours()).isEqualTo(day.getMonthValue()==3 ? 23 : 25);
            assertThat(range.start()).isEqualTo(day);
        }
        var day = LocalDate.of(2027,1,1);
        var india = new McpInput(Map.of("start_date",day.toString(),"end_date",day.toString())).range(day, ZoneId.of("Asia/Kolkata"));
        assertThat(india.startTime().atZone(ZoneId.systemDefault()).toInstant()).isEqualTo(Instant.parse("2026-12-31T18:30:00Z"));
        assertThat(india.endTime().atZone(ZoneId.systemDefault()).toInstant()).isEqualTo(Instant.parse("2027-01-01T18:30:00Z"));
    }

    @Test void strictDateParsingAndInclusiveRangeLimitsArePreserved() {
        var today = LocalDate.of(2027,1,1);
        var zone = ZoneId.of("Asia/Kolkata");
        for (var date : new String[]{"2027-02-30", "2027-1-1", "1899-12-31"})
            assertThatThrownBy(() -> new McpWriteInput(new McpInput(Map.of("logged_date",date))).date(today)).isInstanceOf(IllegalArgumentException.class);
        assertThat(new McpWriteInput(new McpInput(Map.of("logged_date","2024-02-29"))).date(today)).isEqualTo(LocalDate.of(2024,2,29));
        assertThat(new McpInput(Map.of("start_date",today.minusDays(365).toString())).range(today,zone).start()).isEqualTo(today.minusDays(365));
        assertThatThrownBy(() -> new McpInput(Map.of("start_date",today.minusDays(366).toString())).range(today,zone)).isInstanceOf(IllegalArgumentException.class);
    }
}
