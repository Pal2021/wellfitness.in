package com.wellfitness.features.mcp;

import org.springframework.core.env.Environment;
import java.net.URI;
import java.util.Arrays;
import java.util.List;

/** Explicit, fixed endpoints: never derive issuer, audience or callbacks from request headers. */
record OAuthSettings(String issuer, String frontend, String clientId, String clientSecret, List<String> redirects) {
    static final List<String> READ_SCOPES = List.of("profile:read", "workouts:read", "nutrition:read", "weight:read");
    static final List<String> SCOPES = List.of("profile:read", "workouts:read", "nutrition:read", "weight:read",
            "nutrition:write", "workouts:write");

    static OAuthSettings from(Environment env) {
        if (!env.getProperty("app.mcp.enabled", Boolean.class, false))
            throw new IllegalStateException("OAuth requires app.mcp.enabled=true");
        String issuer = env.getRequiredProperty("app.mcp.oauth.issuer");
        String frontend = env.getRequiredProperty("app.mcp.oauth.frontend");
        validateOrigin(issuer);
        validateOrigin(frontend);
        if (env.acceptsProfiles(org.springframework.core.env.Profiles.of("prod", "production"))
                && (!issuer.startsWith("https://") || !frontend.startsWith("https://")))
            throw new IllegalStateException("Production OAuth requires HTTPS issuer and frontend origins");
        String clientId = env.getRequiredProperty("app.mcp.oauth.client-id");
        String secret = env.getRequiredProperty("app.mcp.oauth.client-secret");
        if (clientId.isBlank() || secret.length() < 32)
            throw new IllegalStateException("Configure an OAuth client ID and a secret of at least 32 characters");
        List<String> redirects = Arrays.stream(env.getRequiredProperty("app.mcp.oauth.redirect-uris").split(","))
                .map(String::trim).filter(s -> !s.isEmpty()).toList();
        if (redirects.isEmpty()) throw new IllegalStateException("Exact OAuth callback URLs are required");
        for (String redirect : redirects) {
            URI uri = URI.create(redirect);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                    || uri.getFragment() != null || redirect.contains("*"))
                throw new IllegalStateException("OAuth callbacks must be exact HTTPS URLs from the client portal");
        }
        return new OAuthSettings(issuer, frontend, clientId, secret, redirects);
    }

    private static void validateOrigin(String value) {
        URI uri = URI.create(value);
        boolean local = List.of("localhost", "127.0.0.1", "[::1]").contains(uri.getHost());
        if (!("https".equals(uri.getScheme()) || (local && "http".equals(uri.getScheme())))
                || uri.getHost() == null || uri.getUserInfo() != null || uri.getQuery() != null
                || uri.getFragment() != null || !uri.getPath().isEmpty())
            throw new IllegalStateException("OAuth issuer and frontend must be fixed HTTPS origins (HTTP only on loopback)");
    }

    String resource() { return issuer + "/mcp"; }
    // Chromium applies form-action to the authorization response's cross-origin redirect too.
    // Only configured callback origins are permitted; SAS still validates exact redirect URIs.
    String consentFormAction() {
        return "form-action 'self' " + redirects.stream().map(URI::create)
                .map(uri -> uri.getScheme() + "://" + uri.getRawAuthority()).distinct()
                .collect(java.util.stream.Collectors.joining(" "));
    }
    String challenge() {
        return "Bearer resource_metadata=\"" + issuer + "/.well-known/oauth-protected-resource\", scope=\"profile:read\"";
    }
}
