package com.wellfitness.features.profile;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.profile.entity.BodyMeasurement;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/profile/weight-entries")
@RequiredArgsConstructor
public class WeightEntryController {
    private final BodyMeasurementService measurements;

    public record WeightEntryRequest(LocalDate loggedDate, BigDecimal weightKg) {}

    @GetMapping
    public ResponseEntity<ApiResponse<List<BodyMeasurement>>> list(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(ApiResponse.success(measurements.weightHistory(user.getId())));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<BodyMeasurement>> create(@AuthenticationPrincipal User user,
            @RequestBody WeightEntryRequest request) {
        return ResponseEntity.ok(ApiResponse.success(measurements.saveWeight(user, null, request.loggedDate(), request.weightKg())));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<BodyMeasurement>> update(@AuthenticationPrincipal User user,
            @PathVariable UUID id, @RequestBody WeightEntryRequest request) {
        return ResponseEntity.ok(ApiResponse.success(measurements.saveWeight(user, id, request.loggedDate(), request.weightKg())));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        measurements.deleteWeight(user, id);
        return ResponseEntity.noContent().build();
    }
}
