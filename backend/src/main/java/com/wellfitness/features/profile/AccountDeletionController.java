package com.wellfitness.features.profile;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/profile")
public class AccountDeletionController {
    private final AccountDeletionService service;
    private final boolean enabled;

    public AccountDeletionController(AccountDeletionService service,
            @Value("${app.profile.deletion-enabled:false}") boolean enabled) {
        this.service = service;
        this.enabled = enabled;
    }

    @GetMapping("/deletion")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> availability() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(Map.of("enabled", enabled)));
    }

    @DeleteMapping
    public ResponseEntity<ApiResponse<Void>> delete(@AuthenticationPrincipal User user,
            @RequestBody Confirmation request) {
        if (!enabled) return ResponseEntity.status(403)
                .body(ApiResponse.error("ACCOUNT_DELETION_DISABLED", "Account deletion is currently disabled"));
        service.delete(user.getId(), request.confirmation());
        return ResponseEntity.ok(ApiResponse.success(null, "Account deleted"));
    }

    public record Confirmation(String confirmation) {}
}
