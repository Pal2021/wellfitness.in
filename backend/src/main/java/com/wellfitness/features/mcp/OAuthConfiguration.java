package com.wellfitness.features.mcp;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.server.authorization.*;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationProvider;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationToken;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationValidator;
import org.springframework.security.oauth2.server.authorization.client.*;
import org.springframework.security.oauth2.server.authorization.config.annotation.web.configurers.OAuth2AuthorizationServerConfigurer;
import org.springframework.security.oauth2.server.authorization.settings.*;
import org.springframework.security.oauth2.server.authorization.token.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
class OAuthConfiguration {
    @Bean OAuthSettings oauthSettings(Environment env) { return OAuthSettings.from(env); }

    @Bean RegisteredClientRepository oauthClients(JdbcTemplate jdbc, PasswordEncoder encoder, OAuthSettings settings) {
        var repository = new JdbcRegisteredClientRepository(jdbc);
        var existing = repository.findByClientId(settings.clientId());
        var builder = RegisteredClient.withId(existing == null ? UUID.randomUUID().toString() : existing.getId())
                .clientId(settings.clientId()).clientName("ChatGPT")
                .clientIdIssuedAt(existing == null ? Instant.now() : existing.getClientIdIssuedAt())
                .clientSecret(encoder.encode(settings.clientSecret()))
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN)
                .clientSettings(ClientSettings.builder().requireProofKey(true).requireAuthorizationConsent(true).build())
                .tokenSettings(TokenSettings.builder().accessTokenFormat(OAuth2TokenFormat.REFERENCE)
                        .authorizationCodeTimeToLive(Duration.ofMinutes(2))
                        .accessTokenTimeToLive(Duration.ofMinutes(5)).refreshTokenTimeToLive(Duration.ofDays(7))
                        .reuseRefreshTokens(false).build());
        settings.redirects().forEach(builder::redirectUri);
        OAuthSettings.SCOPES.forEach(builder::scope);
        repository.save(builder.build());
        return repository;
    }

    @Bean OAuth2AuthorizationService oauthAuthorizations(JdbcTemplate jdbc, RegisteredClientRepository clients) {
        return new JdbcOAuth2AuthorizationService(jdbc, clients);
    }
    @Bean OAuth2AuthorizationConsentService oauthConsents(JdbcTemplate jdbc, RegisteredClientRepository clients) {
        return new JdbcOAuth2AuthorizationConsentService(jdbc, clients);
    }
    @Bean AuthorizationServerSettings authorizationServerSettings(OAuthSettings settings) {
        return AuthorizationServerSettings.builder().issuer(settings.issuer()).build();
    }
    @Bean OAuth2TokenGenerator<?> oauthTokenGenerator(OAuthSettings settings) {
        var access = new OAuth2AccessTokenGenerator();
        access.setAccessTokenCustomizer(context -> context.getClaims().issuer(settings.issuer())
                .audience(java.util.Collections.singletonList(settings.resource())));
        return new DelegatingOAuth2TokenGenerator(access, new OAuth2RefreshTokenGenerator());
    }

    @Bean @Order(-20)
    SecurityFilterChain authorizationServerChain(HttpSecurity http, OAuthSettings settings,
            OAuthGrantService grants, PlatformTransactionManager transactions) throws Exception {
        var server = new OAuth2AuthorizationServerConfigurer();
        // The legacy REST AuthenticationManager has no password provider (login uses AuthService).
        // OAuth failures must not fall back into that lazy global manager.
        http.getSharedObject(org.springframework.security.config.annotation.authentication.builders.AuthenticationManagerBuilder.class)
                .parentAuthenticationManager(null);
        http.with(server, config -> {});
        server.authorizationEndpoint(endpoint -> endpoint.consentPage("/oauth2/consent")
                .authenticationProviders(providers -> providers.forEach(provider -> {
                    if (provider instanceof OAuth2AuthorizationCodeRequestAuthenticationProvider code) {
                        code.setAuthenticationValidator(context -> {
                            OAuth2AuthorizationCodeRequestAuthenticationValidator.DEFAULT_REDIRECT_URI_VALIDATOR.accept(context);
                            OAuth2AuthorizationCodeRequestAuthenticationValidator.DEFAULT_SCOPE_VALIDATOR.accept(context);
                            OAuth2AuthorizationCodeRequestAuthenticationToken request = context.getAuthentication();
                            var params = request.getAdditionalParameters();
                            if (!settings.resource().equals(params.get("resource"))
                                    || !"S256".equals(params.get("code_challenge_method"))
                                    || !(params.get("code_challenge") instanceof String challenge)
                                    || !challenge.matches("[A-Za-z0-9_-]{43}")
                                    || request.getState() == null || request.getState().isBlank()) {
                                throw new org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationException(
                                        new OAuth2Error("invalid_request", "An exact resource, state and PKCE S256 challenge are required", null), null);
                            }
                        });
                    }
                })))
                .tokenRevocationEndpoint(endpoint -> endpoint.revocationResponseHandler((request, response, authentication) -> {
                    grants.revoke(request.getParameter("token"), authentication);
                    response.setStatus(200);
                }))
                .authorizationServerMetadataEndpoint(endpoint -> endpoint.authorizationServerMetadataCustomizer(metadata -> {
                    metadata.scopes(scopes -> { scopes.clear(); scopes.addAll(OAuthSettings.SCOPES); });
                    // SAS 1.3 does not guarantee RFC 9207 iss on every error response.
                    metadata.claims(claims -> {
                        claims.remove("authorization_response_iss_parameter_supported");
                        claims.put("grant_types_supported", List.of("authorization_code", "refresh_token"));
                        claims.put("token_endpoint_auth_methods_supported", List.of("client_secret_basic"));
                        claims.put("revocation_endpoint_auth_methods_supported", List.of("client_secret_basic"));
                    });
                }));
        http.securityMatcher(new OrRequestMatcher(server.getEndpointsMatcher(),
                        new AntPathRequestMatcher("/oauth2/authorize")))
                // Do not inherit the broader REST origin patterns for OAuth endpoints.
                .cors(cors -> cors.configurationSource(request -> {
                    var config = new CorsConfiguration();
                    String path = request.getRequestURI().substring(request.getContextPath().length());
                    if ("/oauth2/authorize".equals(path)
                            || "/.well-known/oauth-authorization-server".equals(path)) {
                        config.setAllowedOrigins(List.of(settings.frontend(), settings.issuer()));
                        config.setAllowedMethods("/oauth2/authorize".equals(path)
                                ? List.of("GET", "POST", "OPTIONS") : List.of("GET", "OPTIONS"));
                        config.setAllowedHeaders(List.of("Content-Type", "X-CSRF-TOKEN"));
                        config.setAllowCredentials(true);
                    }
                    // Token/revocation exchanges are server-to-server, not browser CORS APIs.
                    return config;
                }))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .csrf(csrf -> csrf.ignoringRequestMatchers(new AntPathRequestMatcher("/oauth2/token"),
                        new AntPathRequestMatcher("/oauth2/revoke"), new AntPathRequestMatcher("/oauth2/introspect")))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(new LoginUrlAuthenticationEntryPoint("/oauth2/link")))
                .addFilterBefore(new TokenBoundaryFilter(settings, grants, transactions),
                        org.springframework.security.web.access.intercept.AuthorizationFilter.class);
        return http.build();
    }

    @Bean @Order(-10)
    SecurityFilterChain oauthPagesChain(HttpSecurity http, OAuthSettings settings) throws Exception {
        return http.securityMatcher(new OrRequestMatcher(new AntPathRequestMatcher("/oauth2/link/**"),
                        new AntPathRequestMatcher("/oauth2/link"), new AntPathRequestMatcher("/oauth2/consent"),
                        new AntPathRequestMatcher("/.well-known/oauth-protected-resource"),
                        new AntPathRequestMatcher("/.well-known/oauth-protected-resource/mcp")))
                .authorizeHttpRequests(auth -> auth.requestMatchers(new AntPathRequestMatcher("/oauth2/consent"))
                        .authenticated().anyRequest().permitAll())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(new LoginUrlAuthenticationEntryPoint("/oauth2/link")))
                .cors(cors -> cors.configurationSource(request -> {
                    var config = new CorsConfiguration();
                    config.setAllowedOrigins(List.of(settings.frontend()));
                    config.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
                    config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-CSRF-TOKEN"));
                    config.setAllowCredentials(true);
                    return config;
                }))
                .headers(headers -> headers.contentSecurityPolicy(csp -> csp.policyDirectives(
                        "default-src 'none'; style-src 'unsafe-inline'; " + settings.consentFormAction()
                                + "; frame-ancestors 'none'; base-uri 'none'")))
                .build();
    }

    @Bean org.springframework.boot.web.servlet.ServletContextInitializer oauthSessionCookies(OAuthSettings settings) {
        return context -> context.getSessionCookieConfig().setSecure(settings.issuer().startsWith("https://"));
    }

    /** Transaction spans lookup and replacement, serializing concurrent code/refresh/revocation/disconnect. */
    private static final class TokenBoundaryFilter extends OncePerRequestFilter {
        private final OAuthSettings settings;
        private final OAuthGrantService grants;
        private final TransactionTemplate transaction;
        TokenBoundaryFilter(OAuthSettings settings, OAuthGrantService grants, PlatformTransactionManager manager) {
            this.settings = settings; this.grants = grants; transaction = new TransactionTemplate(manager);
        }
        @Override protected boolean shouldNotFilter(HttpServletRequest request) {
            String path = request.getRequestURI().substring(request.getContextPath().length());
            return !"POST".equals(request.getMethod()) || !("/oauth2/token".equals(path) || "/oauth2/revoke".equals(path));
        }
        @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            if (request.getRequestURI().endsWith("/oauth2/token")
                    && (request.getParameterValues("resource") == null || request.getParameterValues("resource").length != 1
                    || !settings.resource().equals(request.getParameter("resource")))) {
                response.setStatus(400); response.setContentType("application/json");
                response.getWriter().write("{\"error\":\"invalid_target\"}"); return;
            }
            try {
                transaction.executeWithoutResult(status -> {
                    grants.lockClient();
                    try { chain.doFilter(request, response); }
                    catch (IOException | ServletException e) { throw new IllegalStateException(e); }
                });
            } catch (IllegalStateException e) {
                if (e.getCause() instanceof IOException io) throw io;
                if (e.getCause() instanceof ServletException servlet) throw servlet;
                throw e;
            }
        }
    }
}
