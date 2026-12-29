package com.wellfitness.features.mcp;

import com.wellfitness.features.auth.UserRepository;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DefaultOAuth2AuthenticatedPrincipal;
import org.springframework.security.oauth2.core.OAuth2AuthenticatedPrincipal;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.resource.introspection.BadOpaqueTokenException;
import org.springframework.security.oauth2.server.resource.introspection.OpaqueTokenIntrospector;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
public class OAuthGrantService implements OpaqueTokenIntrospector {
    private final OAuth2AuthorizationService authorizations;
    private final RegisteredClientRepository clients;
    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final OAuthSettings settings;

    OAuthGrantService(OAuth2AuthorizationService authorizations, RegisteredClientRepository clients,
                      UserRepository users, JdbcTemplate jdbc, OAuthSettings settings) {
        this.authorizations = authorizations; this.clients = clients; this.users = users;
        this.jdbc = jdbc; this.settings = settings;
    }

    @Override
    public OAuth2AuthenticatedPrincipal introspect(String token) {
        var grant = authorizations.findByToken(token, OAuth2TokenType.ACCESS_TOKEN);
        if (grant == null || grant.getAccessToken() == null || !grant.getAccessToken().isActive()) throw invalid();
        var claims = grant.getAccessToken().getClaims();
        var scopes = grant.getAccessToken().getToken().getScopes();
        var client = clients.findById(grant.getRegisteredClientId());
        if (claims == null || client == null || !settings.clientId().equals(client.getClientId())
                || !settings.issuer().equals(String.valueOf(claims.get("iss")))
                || !(claims.get("aud") instanceof List<?> audiences) || !audiences.equals(List.of(settings.resource()))
                || !grant.getPrincipalName().equals(claims.get("sub"))
                || grant.getAccessToken().getToken().getExpiresAt() == null
                || !grant.getAccessToken().getToken().getExpiresAt().isAfter(Instant.now())
                || !OAuthSettings.SCOPES.containsAll(scopes) || !grant.getAuthorizedScopes().containsAll(scopes)) throw invalid();
        try {
            var user = users.findById(UUID.fromString(grant.getPrincipalName())).orElseThrow(OAuthGrantService::invalid);
            if (!Boolean.TRUE.equals(user.getEmailVerified())) throw invalid();
        } catch (IllegalArgumentException e) { throw invalid(); }
        // A validated immutable UUID principal, never a caller-supplied user ID or a serialized User entity.
        return new DefaultOAuth2AuthenticatedPrincipal(grant.getPrincipalName(),
                Map.of("sub", grant.getPrincipalName(), "client_id", client.getClientId(),
                        "grant_id", grant.getId(), "scope", scopes),
                scopes.stream().<org.springframework.security.core.GrantedAuthority>map(s -> new SimpleGrantedAuthority("SCOPE_" + s)).toList());
    }

    private static BadOpaqueTokenException invalid() { return new BadOpaqueTokenException("Invalid or revoked access token"); }

    public List<Map<String, Object>> connected(UUID user) {
        var ids = jdbc.queryForList("SELECT a.id FROM oauth2_authorization a "
                        + "JOIN oauth2_registered_client c ON c.id=a.registered_client_id "
                        + "WHERE a.principal_name=? AND c.client_id=? AND a.refresh_token_expires_at>CURRENT_TIMESTAMP",
                String.class, user.toString(), settings.clientId());
        boolean active = ids.stream().map(authorizations::findById).anyMatch(grant -> grant != null
                && grant.getRefreshToken() != null && grant.getRefreshToken().isActive());
        return active ? List.of(Map.of("name", "ChatGPT", "clientId", settings.clientId())) : List.of();
    }

    @Transactional
    public void disconnect(UUID user) {
        // Same lock order as token issue/refresh/revocation; prevents a racing refresh resurrecting a grant.
        lockClient();
        jdbc.update("DELETE FROM oauth2_authorization WHERE principal_name=? AND registered_client_id IN "
                + "(SELECT id FROM oauth2_registered_client WHERE client_id=?)", user.toString(), settings.clientId());
        jdbc.update("DELETE FROM oauth2_authorization_consent WHERE principal_name=? AND registered_client_id IN "
                + "(SELECT id FROM oauth2_registered_client WHERE client_id=?)", user.toString(), settings.clientId());
    }

    @Transactional
    public void deleteAccount(UUID user) {
        lockClient();
        jdbc.update("DELETE FROM oauth2_authorization WHERE principal_name=?", user.toString());
        jdbc.update("DELETE FROM oauth2_authorization_consent WHERE principal_name=?", user.toString());
    }

    void lockClient() {
        jdbc.queryForList("SELECT id FROM oauth2_registered_client WHERE client_id=? FOR UPDATE", settings.clientId());
    }

    void revoke(String token, org.springframework.security.core.Authentication authentication) {
        var grant = authorizations.findByToken(token, null);
        if (grant != null && authentication.getPrincipal() instanceof
                org.springframework.security.oauth2.server.authorization.authentication.OAuth2ClientAuthenticationToken client
                && client.getRegisteredClient() != null
                && grant.getRegisteredClientId().equals(client.getRegisteredClient().getId())) authorizations.remove(grant);
    }
}
