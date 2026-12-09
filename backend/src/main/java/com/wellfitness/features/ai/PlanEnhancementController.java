package com.wellfitness.features.ai;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.planning.PersonalizedPlanService;
import com.wellfitness.features.planning.PlanModels.Input;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController @RequiredArgsConstructor
public class PlanEnhancementController {
    private final PersonalizedPlanService plans;
    private final AiFeatures features;
    private final CoachService coach;
    public record Explanation(String explanation, boolean enhanced) {}
    @PostMapping("/api/planning/enhance")
    public ApiResponse<Explanation> explain(@AuthenticationPrincipal User user, @Valid @RequestBody Input input) {
        var preview=plans.preview(user.getId(),input);
        String fallback=String.join(" ",preview.explanations());
        if (!features.availability().planEnhancement()) return ApiResponse.success(new Explanation(fallback,false));
        try {
            String context="Goal: "+preview.recommendedGoal()+"; nutrition estimates: "+preview.nutrition()
                    +"; training: "+preview.training().name()+"; weekdays: "+input.getWeekdays()+"; warnings: "+preview.warnings()
                    +"; requested display measurement system: "+input.getMeasurementSystem();
            return ApiResponse.success(new Explanation(coach.explainPlan(user,context).answer(),true));
        } catch (RuntimeException ex) {
            return ApiResponse.success(new Explanation(fallback,false));
        }
    }
}
