package com.wellfitness.features.mcp;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;
import java.util.Map;

@RestController
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
class OAuthMetadataController {
    private final OAuthSettings settings;
    OAuthMetadataController(OAuthSettings settings) { this.settings = settings; }

    @GetMapping({"/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"})
    Map<String, Object> resource() {
        return Map.of("resource", settings.resource(), "resource_name", "WellFitness",
                "authorization_servers", List.of(settings.issuer()), "scopes_supported", OAuthSettings.SCOPES,
                "bearer_methods_supported", List.of("header"));
    }
}
