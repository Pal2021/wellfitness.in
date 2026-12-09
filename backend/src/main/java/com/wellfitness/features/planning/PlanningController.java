package com.wellfitness.features.planning;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import static com.wellfitness.features.planning.PlanModels.*;

@RestController @RequestMapping("/api/planning") @RequiredArgsConstructor
public class PlanningController {
    private final PersonalizedPlanService service;
    @PostMapping({"/preview","/recalculate"})
    public ApiResponse<Preview> preview(@AuthenticationPrincipal User user, @Valid @RequestBody Input input) {
        return ApiResponse.success(service.preview(user.getId(),input));
    }
    @PostMapping("/activate")
    public ApiResponse<PersonalizedPlanService.Current> activate(@AuthenticationPrincipal User user,@Valid @RequestBody Activation input) {
        return ApiResponse.success(service.activate(user.getId(),input),"Your plan is active");
    }
    @GetMapping("/current")
    public ResponseEntity<ApiResponse<PersonalizedPlanService.Current>> current(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(service.current(user.getId())));
    }
}
