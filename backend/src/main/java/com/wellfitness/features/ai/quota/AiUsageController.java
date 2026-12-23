package com.wellfitness.features.ai.quota;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiUsageController {
    private final AiQuotaService quota;

    @GetMapping("/usage")
    public ResponseEntity<ApiResponse<Usage>> usage(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(quota.usage(user.getId())));
    }

    public record Usage(int dailyActions, int usedActions, int remainingActions,
                        long dailyTokens, long remainingTokens, Instant resetAt, Instant serverNow,
                        boolean unlimited) {
        public Usage(int dailyActions, int usedActions, int remainingActions,
                     long dailyTokens, long remainingTokens, Instant resetAt, Instant serverNow) {
            this(dailyActions, usedActions, remainingActions, dailyTokens, remainingTokens,
                    resetAt, serverNow, false);
        }
    }
}
