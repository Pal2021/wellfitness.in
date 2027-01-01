package com.wellfitness.common.time;

import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.auth.entity.User;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class UserDatesTest {
    @Test void indianCalendarRollsAt1830UtcWithoutDependingOnTheClockZone() {
        var user = User.builder().timeZone("Asia/Kolkata").build();
        for (var time : List.of("2026-12-31T18:29:59.999Z", "2026-12-31T18:30:00Z", "2027-01-01T00:00:00Z")) {
            var instant = Instant.parse(time);
            var dates = new UserDates(mock(UserRepository.class), Clock.fixed(instant, ZoneId.of("America/Los_Angeles")));
            assertThat(dates.today(user)).isEqualTo(time.contains("18:29") ? LocalDate.of(2026,12,31) : LocalDate.of(2027,1,1));
        }
    }

    @Test void eachAccountUsesItsPersistedZoneIncludingNegativeAndQuarterHourOffsets() {
        var users = mock(UserRepository.class);
        var instant = Instant.parse("2026-12-31T18:20:00Z");
        var dates = new UserDates(users, Clock.fixed(instant, ZoneOffset.UTC));
        for (var zone : List.of("UTC", "Asia/Kolkata", "Asia/Kathmandu", "America/Los_Angeles", "Pacific/Kiritimati")) {
            var id = UUID.randomUUID();
            when(users.findById(id)).thenReturn(Optional.of(User.builder().id(id).timeZone(zone).build()));
            assertThat(dates.zone(id)).isEqualTo(ZoneId.of(zone));
            assertThat(dates.today(id)).isEqualTo(instant.atZone(ZoneId.of(zone)).toLocalDate());
        }
        assertThat(dates.today(User.builder().build())).isEqualTo(LocalDate.of(2026,12,31));
        assertThatThrownBy(() -> dates.zone(UUID.randomUUID())).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void onlyValidIanaZonesCanBeStored() {
        assertThat(UserDates.validateZone("Asia/Kolkata").getId()).isEqualTo("Asia/Kolkata");
        assertThat(UserDates.validateZone("UTC").getId()).isEqualTo("UTC");
        for (String invalid : Arrays.asList(null, "", "IST", "+05:30", "Invalid/Zone"))
            assertThatThrownBy(() -> UserDates.validateZone(invalid)).isInstanceOf(IllegalArgumentException.class);
    }
}
