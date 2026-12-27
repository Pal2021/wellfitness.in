package com.wellfitness.features.profile;

import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.common.exception.ResourceNotFoundException;
import com.wellfitness.features.profile.entity.BodyMeasurement;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class BodyMeasurementService {
    private final BodyMeasurementRepository measurements;
    private final UserRepository users;

    public void recordToday(User user) {
        if (user.getBodyweightKg() == null && user.getHeightCm() == null) return;
        LocalDate today = LocalDate.now();
        BodyMeasurement measurement = measurements.findByUserIdAndLoggedDate(user.getId(), today)
                .orElseGet(BodyMeasurement::new);
        measurement.setUserId(user.getId());
        measurement.setLoggedDate(today);
        measurement.setWeightKg(user.getBodyweightKg());
        measurement.setHeightCm(user.getHeightCm());
        measurements.save(measurement);
    }

    public List<BodyMeasurement> weightHistory(UUID userId) {
        return measurements.findByUserIdAndWeightKgIsNotNullOrderByLoggedDateAsc(userId);
    }

    @Transactional
    public BodyMeasurement saveWeight(User user, UUID id, LocalDate date, BigDecimal weightKg) {
        if (date == null || date.isAfter(LocalDate.now()) || date.isBefore(LocalDate.of(1900, 1, 1)))
            throw new BadRequestException("Choose a valid date up to today");
        if (weightKg == null || weightKg.compareTo(BigDecimal.valueOf(20)) < 0
                || weightKg.compareTo(BigDecimal.valueOf(500)) > 0 || weightKg.scale() > 2)
            throw new BadRequestException("Weight must be 20 to 500 kg with at most two decimal places");
        BodyMeasurement existing = id == null ? null : measurements.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Weight entry not found"));
        BodyMeasurement onDate = measurements.findByUserIdAndLoggedDate(user.getId(), date).orElse(null);
        if (onDate != null && existing != null && !onDate.getId().equals(existing.getId())
                && onDate.getWeightKg() != null)
            throw new BadRequestException("A measurement already exists on this date");
        BodyMeasurement entry;
        if (existing != null && !existing.getLoggedDate().equals(date)
                && (existing.getHeightCm() != null || onDate != null)) {
            // Preserve height on the old date and reuse a height-only row on the new date.
            if (existing.getHeightCm() == null) measurements.delete(existing);
            else { existing.setWeightKg(null); measurements.save(existing); }
            entry = onDate == null ? new BodyMeasurement() : onDate;
        } else entry = existing == null ? (onDate == null ? new BodyMeasurement() : onDate) : existing;
        entry.setUserId(user.getId());
        entry.setLoggedDate(date);
        entry.setWeightKg(weightKg);
        BodyMeasurement saved = measurements.save(entry);
        syncCurrentWeight(user);
        return saved;
    }

    @Transactional
    public void deleteWeight(User user, UUID id) {
        BodyMeasurement entry = measurements.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Weight entry not found"));
        if (entry.getWeightKg() == null) throw new ResourceNotFoundException("Weight entry not found");
        if (entry.getHeightCm() == null) measurements.delete(entry);
        else { entry.setWeightKg(null); measurements.save(entry); }
        syncCurrentWeight(user);
    }

    private void syncCurrentWeight(User user) {
        var history = weightHistory(user.getId());
        user.setBodyweightKg(history.isEmpty() ? null : history.get(history.size() - 1).getWeightKg());
        users.save(user);
    }
}
