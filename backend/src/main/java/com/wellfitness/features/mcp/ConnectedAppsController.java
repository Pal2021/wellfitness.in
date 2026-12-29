package com.wellfitness.features.mcp;

import com.wellfitness.features.auth.entity.User;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/profile/connected-apps")
class ConnectedAppsController {
    private final ObjectProvider<OAuthGrantService> grants;
    ConnectedAppsController(ObjectProvider<OAuthGrantService> grants) { this.grants = grants; }

    @GetMapping Map<String, Object> list(@AuthenticationPrincipal User user) {
        var service = grants.getIfAvailable();
        return Map.of("enabled", service != null, "apps", service == null ? List.of() : service.connected(user.getId()));
    }
    @DeleteMapping("/chatgpt") void disconnect(@AuthenticationPrincipal User user) {
        var service = grants.getIfAvailable();
        if (service != null) service.disconnect(user.getId());
    }
}
