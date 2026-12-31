package com.wellfitness.features.diet.nutrients;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;

@RestController @RequestMapping("/api/diet/nutrients") @RequiredArgsConstructor
public class NutrientController {
    private final NutrientInsightsService insights;
    @GetMapping public ApiResponse<NutrientInsightsService.Insights> get(@AuthenticationPrincipal User user,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end) {
        return ApiResponse.success(insights.insights(user.getId(), start, end));
    }
    @GetMapping("/settings") public ApiResponse<NutrientPreferences> settings(@AuthenticationPrincipal User user) {
        return ApiResponse.success(insights.settings(user.getId()));
    }
    @PutMapping("/settings") public ApiResponse<NutrientPreferences> save(@AuthenticationPrincipal User user, @RequestBody NutrientPreferences body) {
        return ApiResponse.success(insights.saveSettings(user.getId(), body));
    }
}
