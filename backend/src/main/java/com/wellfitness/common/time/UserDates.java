package com.wellfitness.common.time;

import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.auth.entity.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.time.*;
import java.util.UUID;

/** Calendar dates belong to the account, not the host running a request. */
@Service
public class UserDates {
    private final UserRepository users;
    private final Clock clock;

    @Autowired
    public UserDates(UserRepository users) { this(users, Clock.systemUTC()); }

    public UserDates(UserRepository users, Clock clock) {
        this.users = users;
        this.clock = clock;
    }

    public static ZoneId validateZone(String value) {
        if (value == null || !ZoneId.getAvailableZoneIds().contains(value))
            throw new IllegalArgumentException("Choose a valid IANA time zone, for example Asia/Kolkata");
        return ZoneId.of(value);
    }

    public static ZoneId zoneOf(User user) {
        return user.getTimeZone() == null || user.getTimeZone().isBlank()
                ? ZoneId.of("UTC") : validateZone(user.getTimeZone());
    }

    public ZoneId zone(UUID user) {
        return zoneOf(users.findById(user).orElseThrow(() -> new IllegalArgumentException("Account unavailable")));
    }

    public LocalDate today(ZoneId zone) { return LocalDate.now(clock.withZone(zone)); }
    public LocalDate today(UUID user) { return today(zone(user)); }
    public LocalDate today(User user) { return today(zoneOf(user)); }
}
