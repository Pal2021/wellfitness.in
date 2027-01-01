package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.common.security.JwtUtil;
import com.wellfitness.common.time.UserDates;
import com.wellfitness.features.auth.*;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.exercise.ExerciseRepository;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.workout.*;
import com.wellfitness.features.workout.entity.*;
import com.wellfitness.features.workout.history.*;
import com.wellfitness.features.diet.*;
import com.wellfitness.features.diet.entity.*;
import com.wellfitness.features.profile.BodyMeasurementRepository;
import com.wellfitness.features.profile.entity.BodyMeasurement;
import com.wellfitness.features.split.UserSplitRepository;
import com.wellfitness.features.split.entity.*;
import com.wellfitness.features.pr.PersonalRecordRepository;
import com.wellfitness.features.pr.entity.PersonalRecord;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.resource.introspection.BadOpaqueTokenException;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "app.mcp.enabled=true", "app.mcp.oauth.enabled=true", "server.address=127.0.0.1",
        "app.mcp.oauth.issuer=https://auth.wellfitness.test", "app.mcp.oauth.frontend=https://www.wellfitness.test",
        "app.mcp.oauth.client-id=chatgpt-test", "app.mcp.oauth.client-secret=local-test-secret-not-production-0123456789",
        "app.mcp.oauth.redirect-uris=https://chatgpt.example/callback",
        "spring.datasource.url=jdbc:h2:mem:oauthphase2;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.sql.init.mode=always", "spring.sql.init.schema-locations=file:sql/mcp_oauth_schema.sql",
        "logging.level.root=WARN", "logging.level.org.springframework=WARN", "logging.level.org.hibernate=WARN"
})
@AutoConfigureMockMvc
class OAuthIntegrationTest {
    private static final String RESOURCE = "https://auth.wellfitness.test/mcp";
    private static final String CLIENT = "chatgpt-test";
    private static final String SECRET = "local-test-secret-not-production-0123456789";
    private static final String CALLBACK = "https://chatgpt.example/callback";
    private static final String VERIFIER = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH";
    @Autowired MockMvc mvc;
    @Autowired org.springframework.web.context.WebApplicationContext webContext;
    @Autowired ObjectMapper mapper;
    @Autowired UserRepository users;
    @Autowired JwtUtil jwt;
    @Autowired JdbcTemplate jdbc;
    @Autowired OAuthGrantService grants;
    @Autowired OAuth2AuthorizationService authorizations;
    @Autowired com.wellfitness.features.profile.AccountDeletionService accounts;
    @Autowired ExerciseRepository exercises;
    @Autowired WorkoutSessionRepository workouts;
    @Autowired WorkoutSetRepository workoutSets;
    @Autowired HistoricalExercisePerformanceRepository imports;
    @Autowired MealEntryRepository meals;
    @Autowired NutritionTargetRepository targets;
    @Autowired BodyMeasurementRepository measurements;
    @Autowired UserSplitRepository splits;
    @Autowired PersonalRecordRepository personalRecords;
    @Autowired com.wellfitness.features.planning.PersonalizedPlanRepository personalizedPlans;
    @Autowired McpFitnessWriteService writes;
    @Autowired WorkoutService workoutService;
    @MockBean McpProductNutrition products;
    @SpyBean UserDates accountDates;
    @LocalServerPort int port;
    @MockBean EmailService emails;
    @MockBean EmailOtpService otps;
    @MockBean GoogleTokenVerifierService google;
    private User owner;
    private User other;

    @BeforeEach void setup() {
        jdbc.update("DELETE FROM oauth2_authorization");
        jdbc.update("DELETE FROM oauth2_authorization_consent");
        owner = createUser(true); other = createUser(true);
    }

    @Test void discoveryAndAnonymousChallenge() throws Exception {
        mvc.perform(get("/.well-known/oauth-protected-resource"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resource").value(RESOURCE))
                .andExpect(jsonPath("$.scopes_supported.length()").value(6));
        mvc.perform(get("/.well-known/oauth-authorization-server"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.issuer").value("https://auth.wellfitness.test"))
                .andExpect(jsonPath("$.code_challenge_methods_supported[0]").value("S256"))
                .andExpect(jsonPath("$.authorization_response_iss_parameter_supported").doesNotExist())
                .andExpect(jsonPath("$.registration_endpoint").doesNotExist());
        mvc.perform(post("/mcp")).andExpect(status().isUnauthorized())
                .andExpect(header().string("WWW-Authenticate", org.hamcrest.Matchers.containsString("resource_metadata=")));
    }

    @Test void linkingCorsAllowsOnlyConfiguredFrontendWithCredentials() throws Exception {
        mvc.perform(options("/oauth2/link/session").header("Origin", "https://www.wellfitness.test")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "authorization,x-csrf-token"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://www.wellfitness.test"))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        mvc.perform(options("/oauth2/link/session").header("Origin", "https://foreign.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test void existingVerifiedLoginBridgesToIsolatedSessionWithCsrf() throws Exception {
        var start = authorize(null, "S256", RESOURCE, CALLBACK);
        assertThat(start.getResponse().getRedirectedUrl()).endsWith("/oauth2/link");
        var session = (MockHttpSession) start.getRequest().getSession(false);
        var context = mvc.perform(get("/oauth2/link/context").session(session)).andExpect(status().isOk()).andReturn();
        String csrf = mapper.readTree(context.getResponse().getContentAsString()).path("csrf").asText();
        mvc.perform(post("/oauth2/link/session").session(session).header("Authorization", bearer(owner)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/oauth2/link/session").session(session).header("X-CSRF-TOKEN", csrf)
                        .header("Authorization", bearer(createUser(false))))
                .andExpect(status().isForbidden());
        var linked = mvc.perform(post("/oauth2/link/session").session(session).header("X-CSRF-TOKEN", csrf)
                        .header("Authorization", bearer(owner))).andExpect(status().isOk()).andReturn();
        String redirect = mapper.readTree(linked.getResponse().getContentAsString()).path("redirect").asText();
        assertThat(redirect).startsWith("https://auth.wellfitness.test/oauth2/authorize?");
        mvc.perform(get("/api/profile").session(session)).andExpect(status().isForbidden());
        mvc.perform(get("/api/profile").header("Authorization", bearer(owner))).andExpect(status().isOk());
        var consent = mvc.perform(get(URI.create(redirect)).session(session)).andExpect(status().is3xxRedirection()).andReturn();
        var rendered = mvc.perform(get(URI.create(consent.getResponse().getRedirectedUrl())).session(session))
                .andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("Connect ChatGPT")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Read only")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("send your selected fitness, nutrition and body weight data to OpenAI")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("does not delete information already shared")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Profile &rarr; Connected Apps")))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store"))).andReturn();
        java.nio.file.Files.writeString(java.nio.file.Path.of(System.getProperty("java.io.tmpdir"),
                "wellfitness-oauth-consent.html"), rendered.getResponse().getContentAsString());
    }

    @Test void authorizationCorsIsRestrictedToRequiredOriginsMethodsAndHeaders() throws Exception {
        mvc.perform(options("/oauth2/authorize").header("Origin", "https://www.wellfitness.test")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type,x-csrf-token"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://www.wellfitness.test"));
        mvc.perform(options("/oauth2/authorize").header("Origin", "https://www.wellfitness.test")
                        .header("Access-Control-Request-Method", "DELETE"))
                .andExpect(status().isForbidden());
        mvc.perform(options("/oauth2/authorize").header("Origin", "https://www.wellfitness.test")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/oauth2/token").header("Origin", "https://www.wellfitness.test"))
                .andExpect(status().isForbidden()).andExpect(content().string("Invalid CORS request"));
    }

    @Test void proxiedCrossOriginLoginResumeAndConsentPreserveOriginCsrfAndPkce() throws Exception {
        // Test-only forwarding filter models HTTPS terminated at the trusted ingress.
        // Production uses Tomcat native forwarding and must trust only that ingress.
        var browser = org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(webContext)
                .addFilters(new org.springframework.web.filter.ForwardedHeaderFilter())
                .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity()).build();
        var forwarded = new org.springframework.http.HttpHeaders();
        forwarded.set("X-Forwarded-Proto", "https");
        forwarded.set("X-Forwarded-Host", "auth.wellfitness.test");
        forwarded.set("X-Forwarded-Port", "443");
        var start = browser.perform(get("/oauth2/authorize").headers(forwarded)
                        .queryParam("response_type", "code").queryParam("client_id", CLIENT)
                        .queryParam("redirect_uri", CALLBACK).queryParam("scope", "profile:read")
                        .queryParam("state", "proxied-consent-regression").queryParam("resource", RESOURCE)
                        .queryParam("code_challenge", challenge()).queryParam("code_challenge_method", "S256"))
                .andExpect(status().is3xxRedirection()).andReturn();
        assertThat(start.getResponse().getRedirectedUrl()).isEqualTo("https://auth.wellfitness.test/oauth2/link");
        var session = (MockHttpSession) start.getRequest().getSession(false);
        var context = browser.perform(get("/oauth2/link/context").headers(forwarded).session(session)
                        .header("Origin", "https://www.wellfitness.test"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Credentials", "true")).andReturn();
        String csrf = mapper.readTree(context.getResponse().getContentAsString()).path("csrf").asText();
        var linked = browser.perform(post("/oauth2/link/session").headers(forwarded).session(session)
                        .header("Origin", "https://www.wellfitness.test").header("Authorization", bearer(owner)).header("X-CSRF-TOKEN", csrf))
                .andExpect(status().isOk()).andReturn();
        String redirect = mapper.readTree(linked.getResponse().getContentAsString()).path("redirect").asText();
        assertThat(redirect).startsWith("https://auth.wellfitness.test/oauth2/authorize?");
        var resumed = browser.perform(get(URI.create("/oauth2/authorize?" + URI.create(redirect).getRawQuery()))
                        .headers(forwarded).session(session)).andExpect(status().is3xxRedirection()).andReturn();
        String consentUrl = resumed.getResponse().getRedirectedUrl();
        assertThat(consentUrl).startsWith("https://auth.wellfitness.test/oauth2/consent?");
        var consent = browser.perform(get(URI.create("/oauth2/consent?" + URI.create(consentUrl).getRawQuery())).headers(forwarded).session(session))
                .andExpect(status().isOk()).andExpect(header().string("Referrer-Policy", "same-origin")).andReturn();
        String html = consent.getResponse().getContentAsString();
        assertThat(html).contains("method=\"post\" action=\"/oauth2/authorize\"");
        var csrfField = java.util.regex.Pattern.compile("name=\"_csrf\" value=\"([^\"]+)\"").matcher(html);
        assertThat(csrfField.find()).isTrue();
        String formCsrf = csrfField.group(1), state = query(consentUrl, "state");
        for (String origin : new String[]{"null", "https://foreign.example", "https://untrusted.vercel.app"}) {
            browser.perform(post("/oauth2/authorize").headers(forwarded).session(session)
                            .header("Origin", origin).header("Sec-Fetch-Mode", "navigate").header("Sec-Fetch-Dest", "document")
                            .param("client_id", CLIENT).param("state", state).param("scope", "profile:read").param("_csrf", formCsrf))
                    .andExpect(status().isForbidden()).andExpect(content().string("Invalid CORS request"));
        }
        browser.perform(post("/oauth2/authorize").headers(forwarded).session(session)
                        .header("Origin", "https://auth.wellfitness.test").param("client_id", CLIENT).param("state", state))
                .andExpect(status().isForbidden()); // Trusted origin cannot bypass missing CSRF.
        var accepted = browser.perform(post("/oauth2/authorize").headers(forwarded).session(session)
                        .header("Origin", "https://auth.wellfitness.test").contentType("application/x-www-form-urlencoded")
                        .param("client_id", CLIENT).param("state", state).param("scope", "profile:read").param("_csrf", formCsrf))
                .andExpect(status().is3xxRedirection()).andReturn();
        String code = query(accepted.getResponse().getRedirectedUrl(), "code");
        assertThat(code).isNotBlank();
        token(code, VERIFIER, RESOURCE).andExpect(status().isOk()).andExpect(jsonPath("$.scope").value("profile:read"));
    }

    @Test void browserEncodedConsentOverRealHttpKeepsSessionAndIssuesCode() throws Exception {
        var client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build();
        String startQuery = "response_type=code&client_id=" + CLIENT + "&redirect_uri=" + enc(CALLBACK)
                + "&scope=" + enc(String.join(" ", OAuthSettings.SCOPES)) + "&state=http-browser-regression&resource="
                + enc(RESOURCE) + "&code_challenge=" + challenge() + "&code_challenge_method=S256";
        var start = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/oauth2/authorize?" + startQuery))
                .GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(start.statusCode()).isEqualTo(302);
        String cookie = start.headers().firstValue("Set-Cookie").orElseThrow().split(";", 2)[0];
        var context = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/oauth2/link/context"))
                .header("Cookie", cookie).header("Origin", "https://www.wellfitness.test").GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(context.statusCode()).isEqualTo(200);
        var linked = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/oauth2/link/session"))
                .header("Cookie", cookie).header("Origin", "https://www.wellfitness.test").header("Authorization", bearer(owner))
                .header("X-CSRF-TOKEN", mapper.readTree(context.body()).path("csrf").asText())
                .POST(HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(linked.statusCode()).isEqualTo(200);
        cookie = linked.headers().firstValue("Set-Cookie").orElseThrow().split(";", 2)[0];
        String resume = mapper.readTree(linked.body()).path("redirect").asText();
        var resumed = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/oauth2/authorize?" + URI.create(resume).getRawQuery()))
                .header("Cookie", cookie).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(resumed.statusCode()).isEqualTo(302);
        URI consentUri = URI.create(resumed.headers().firstValue("Location").orElseThrow());
        var consent = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + consentUri.getRawPath() + "?" + consentUri.getRawQuery()))
                .header("Cookie", cookie).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(consent.statusCode()).isEqualTo(200);
        var nonce = java.util.regex.Pattern.compile("<script nonce=\"([^\"]+)\"").matcher(consent.body());
        assertThat(nonce.find()).isTrue();
        assertThat(consent.headers().firstValue("Content-Security-Policy").orElseThrow())
                .contains("script-src 'nonce-" + nonce.group(1) + "'").doesNotContain("script-src 'unsafe-inline'");
        // Browsers apply every returned policy to the complete form redirect chain, not only the POST.
        // A successful backend 302 alone cannot detect the production Chromium CSP failure.
        for (String policy : consent.headers().allValues("Content-Security-Policy")) {
            String formAction = Arrays.stream(policy.split(";")).map(String::trim)
                    .filter(directive -> directive.startsWith("form-action ")).findFirst().orElseThrow();
            assertThat(formAction).isEqualTo("form-action 'self' https://chatgpt.example");
        }
        java.nio.file.Files.writeString(java.nio.file.Path.of(System.getProperty("java.io.tmpdir"),
                "wellfitness-consent-submit-guard.html"), consent.body());
        String form = consent.body().split("<form", 2)[1].split("</form>", 2)[0];
        // A browser submits checked checkboxes only; optional write scopes start unchecked.
        var controls = java.util.regex.Pattern.compile("<input[^>]*>").matcher(form);
        var encoded = new ArrayList<String>();
        while (controls.find()) {
            String control = controls.group();
            if (control.contains("type=\"checkbox\"") && !control.contains(" checked")) continue;
            var fields = java.util.regex.Pattern.compile("name=\"([^\"]+)\" value=\"([^\"]*)\"").matcher(control);
            if (fields.find()) encoded.add(enc(fields.group(1)) + "=" + enc(fields.group(2)));
        }
        assertThat(encoded.stream().filter(value -> value.startsWith("scope=")).count()).isEqualTo(4);
        var submission = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/oauth2/authorize"))
                .header("Cookie", cookie).header("Origin", "https://auth.wellfitness.test")
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(String.join("&", encoded))).build();
        var accepted = client.send(submission, HttpResponse.BodyHandlers.ofString());
        assertThat(accepted.statusCode()).isEqualTo(302);
        assertThat(accepted.headers().firstValue("Location").orElseThrow()).startsWith(CALLBACK + "?");
        assertThat(query(accepted.headers().firstValue("Location").orElseThrow(), "code")).isNotBlank();
        // Reproduces the production symptom: a second POST cannot reuse consumed consent state.
        var duplicate = client.send(submission, HttpResponse.BodyHandlers.ofString());
        assertThat(duplicate.statusCode()).isEqualTo(400);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM oauth2_authorization WHERE principal_name=? AND authorization_code_value IS NOT NULL",
                Integer.class, owner.getId().toString())).isEqualTo(1);
    }

    private static String enc(String value) { return java.net.URLEncoder.encode(value, StandardCharsets.UTF_8); }

    @Test void consentDenialIssuesNoTokensAndRequiresCsrf() throws Exception {
        var start = authorize(owner, "S256", RESOURCE, CALLBACK);
        String state = query(start.getResponse().getRedirectedUrl(), "state");
        mvc.perform(post("/oauth2/authorize").with(user(owner.getId().toString())).param("client_id", CLIENT).param("state", state))
                .andExpect(status().isForbidden());
        var denied = mvc.perform(post("/oauth2/authorize").with(user(owner.getId().toString())).with(csrf())
                        .param("client_id", CLIENT).param("state", state))
                .andExpect(status().is3xxRedirection()).andReturn();
        assertThat(query(denied.getResponse().getRedirectedUrl(), "error")).isEqualTo("access_denied");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM oauth2_authorization WHERE access_token_value IS NOT NULL", Integer.class)).isZero();
    }

    @Test void consentCannotBeTransferredToAnotherAccount() throws Exception {
        var start = authorize(owner, "S256", RESOURCE, CALLBACK);
        mvc.perform(post("/oauth2/authorize").with(user(other.getId().toString())).with(csrf())
                        .param("client_id", CLIENT).param("state", query(start.getResponse().getRedirectedUrl(), "state"))
                        .param("scope", OAuthSettings.SCOPES.toArray(String[]::new)))
                .andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM oauth2_authorization WHERE access_token_value IS NOT NULL", Integer.class)).isZero();
    }

    @Test void accountDeletionCleansUpOnlyItsAuthorizationsAndConsents() throws Exception {
        var a = tokens(owner); var b = tokens(other);
        accounts.delete(owner.getId(), "DELETE");
        assertThat(users.findById(owner.getId())).isEmpty();
        assertThatThrownBy(() -> grants.introspect(a.path("access_token").asText())).isInstanceOf(BadOpaqueTokenException.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM oauth2_authorization_consent WHERE principal_name=?",
                Integer.class, owner.getId().toString())).isZero();
        assertThat(grants.introspect(b.path("access_token").asText()).getName()).isEqualTo(other.getId().toString());
    }

    @Test void tokenEndpointRequiresClientSecretAndExactResourceOnRefresh() throws Exception {
        var tokens = tokens(owner);
        mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, "wrong"))
                        .param("grant_type", "refresh_token").param("refresh_token", tokens.path("refresh_token").asText())
                        .param("resource", RESOURCE)).andExpect(status().isUnauthorized());
        mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET))
                        .param("grant_type", "refresh_token").param("refresh_token", tokens.path("refresh_token").asText())
                        .param("resource", "https://evil.example/mcp")).andExpect(status().isBadRequest());
        refresh(tokens.path("refresh_token").asText()).andExpect(status().isOk());
    }

    @Test void pkceResourceRedirectAndScopeValidation() throws Exception {
        for (String method : List.of("plain", "")) {
            var result = authorize(owner, method, RESOURCE, CALLBACK);
            assertThat(result.getResponse().getStatus()).isBetween(400, 499);
        }
        assertThat(authorize(owner, "S256", "https://evil.example/mcp", CALLBACK).getResponse().getStatus()).isBetween(400, 499);
        assertThat(authorize(owner, "S256", RESOURCE, "https://evil.example/callback").getResponse().getStatus()).isEqualTo(400);
        mvc.perform(get("/oauth2/authorize").with(user(owner.getId().toString()))
                        .queryParam("response_type", "code").queryParam("client_id", CLIENT).queryParam("redirect_uri", CALLBACK)
                        .queryParam("scope", "write:everything").queryParam("state", "state").queryParam("resource", RESOURCE)
                        .queryParam("code_challenge", challenge()).queryParam("code_challenge_method", "S256"))
                .andExpect(status().is3xxRedirection()).andExpect(redirectedUrlPattern(CALLBACK + "?error=invalid_scope*"));
        String code = code(owner);
        token(code, "incorrect-verifier", RESOURCE).andExpect(status().isBadRequest());
        token(code, VERIFIER, "https://evil.example/mcp").andExpect(status().isBadRequest());
    }

    @Test void codeIsSingleUseAndRefreshRotatesAndRejectsReuse() throws Exception {
        String code = code(owner);
        var tokens = json(token(code, VERIFIER, RESOURCE).andExpect(status().isOk()).andReturn());
        assertThat(tokens.path("expires_in").asInt()).isBetween(298, 300);
        var principal = grants.introspect(tokens.path("access_token").asText());
        assertThat(principal.getName()).isEqualTo(owner.getId().toString());
        assertThat(principal.getAttributes()).doesNotContainKeys("email", "passwordHash");
        var rotated = json(refresh(tokens.path("refresh_token").asText()).andExpect(status().isOk()).andReturn());
        assertThat(rotated.path("refresh_token").asText()).isNotEqualTo(tokens.path("refresh_token").asText());
        refresh(tokens.path("refresh_token").asText()).andExpect(status().isBadRequest());
        assertThatThrownBy(() -> grants.introspect(tokens.path("access_token").asText())).isInstanceOf(BadOpaqueTokenException.class);
        assertThat(grants.introspect(rotated.path("access_token").asText()).getName()).isEqualTo(owner.getId().toString());
        token(code, VERIFIER, RESOURCE).andExpect(status().isBadRequest());
    }

    @Test void refreshRaceOnlyOneRequestSucceeds() throws Exception {
        var tokens = tokens(owner);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var tasks = List.<java.util.concurrent.Callable<Integer>>of(
                    () -> refresh(tokens.path("refresh_token").asText()).andReturn().getResponse().getStatus(),
                    () -> refresh(tokens.path("refresh_token").asText()).andReturn().getResponse().getStatus());
            var results = pool.invokeAll(tasks);
            assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(200, 400);
        } finally { pool.shutdownNow(); }
    }

    @Test void revocationInvalidatesAccessAndRefreshAndDisconnectIsAccountScoped() throws Exception {
        var a = tokens(owner); var b = tokens(other);
        mvc.perform(get("/api/profile/connected-apps").header("Authorization", bearer(owner)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.apps[0].name").value("ChatGPT"));
        mvc.perform(delete("/api/profile/connected-apps/chatgpt").header("Authorization", bearer(owner))
                        .param("userId", other.getId().toString())).andExpect(status().isOk());
        assertThatThrownBy(() -> grants.introspect(a.path("access_token").asText())).isInstanceOf(BadOpaqueTokenException.class);
        refresh(a.path("refresh_token").asText()).andExpect(status().isBadRequest());
        assertThat(grants.introspect(b.path("access_token").asText()).getName()).isEqualTo(other.getId().toString());
        mvc.perform(post("/oauth2/revoke").with(httpBasic(CLIENT, SECRET)).param("token", b.path("access_token").asText()))
                .andExpect(status().isOk());
        assertThatThrownBy(() -> grants.introspect(b.path("access_token").asText())).isInstanceOf(BadOpaqueTokenException.class);
        refresh(b.path("refresh_token").asText()).andExpect(status().isBadRequest());
    }

    @Test void invalidIssuerAudienceExpiryAndTokenFamiliesAreRejected() throws Exception {
        var tokens = tokens(owner);
        String token = tokens.path("access_token").asText();
        var original = authorizations.findByToken(token, OAuth2TokenType.ACCESS_TOKEN);
        for (String claim : List.of("iss", "aud", "sub")) {
            var claims = new HashMap<String, Object>(original.getAccessToken().getClaims());
            claims.put(claim, claim.equals("aud") ? Collections.singletonList("https://evil.example") : "wrong");
            authorizations.save(OAuth2Authorization.from(original).token(original.getAccessToken().getToken(),
                    metadata -> metadata.put(OAuth2Authorization.Token.CLAIMS_METADATA_NAME, claims)).build());
            assertThatThrownBy(() -> grants.introspect(token)).isInstanceOf(BadOpaqueTokenException.class);
        }
        var expired = new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, token,
                Instant.now().minusSeconds(600), Instant.now().minusSeconds(300), Set.of("profile:read"));
        authorizations.save(OAuth2Authorization.from(original).token(expired, metadata -> metadata.putAll(original.getAccessToken().getMetadata())).build());
        mvc.perform(post("/mcp").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
        mvc.perform(post("/mcp").header("Authorization", bearer(owner))).andExpect(status().isUnauthorized());
        mvc.perform(post("/mcp").header("Authorization", "Bearer random")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/profile").header("Authorization", "Bearer " + tokens.path("refresh_token").asText())).andExpect(status().isForbidden());
        mvc.perform(get("/api/profile").header("Authorization", "Bearer " + token)).andExpect(status().isForbidden());
    }

    @Test void refreshCannotEscalateScopes() throws Exception {
        var tokens = tokens(owner);
        mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "refresh_token")
                        .param("refresh_token", tokens.path("refresh_token").asText()).param("resource", RESOURCE)
                        .param("scope", "admin:write"))
                .andExpect(status().isBadRequest());
        var limited = json(mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "refresh_token")
                        .param("refresh_token", tokens.path("refresh_token").asText()).param("resource", RESOURCE)
                        .param("scope", "weight:read")).andExpect(status().isOk()).andReturn());
        assertThat(grants.introspect(limited.path("access_token").asText()).getAuthorities())
                .extracting("authority").containsExactly("SCOPE_weight:read");
        mvc.perform(post("/mcp").header("Authorization", "Bearer " + limited.path("access_token").asText()))
                .andExpect(status().isNotFound()); // MockMvc does not dispatch the SDK servlet; real HTTP coverage below.
    }

    @Test void authenticatedRealMcpRoundTripAndSessionIsolation() throws Exception {
        var a = tokens(owner); var b = tokens(other);
        var client = HttpClient.newHttpClient();
        String init = mapper.writeValueAsString(Map.of("jsonrpc", "2.0", "id", 1, "method", "initialize", "params",
                Map.of("protocolVersion", "2025-11-25", "capabilities", Map.of(), "clientInfo", Map.of("name", "oauth-test", "version", "1"))));
        var initialized = send(client, a, null, init);
        assertThat(initialized.statusCode()).isEqualTo(200);
        String session = initialized.headers().firstValue("Mcp-Session-Id").orElseThrow();
        assertThat(send(client, b, session, "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/list\"}").statusCode()).isEqualTo(404);
        assertThat(send(client, a, session, "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}").statusCode()).isEqualTo(202);
        var tools = send(client, a, session, "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/list\"}");
        assertThat(tools.statusCode()).isEqualTo(200);
        assertThat(tools.body()).contains("wellfitness_connection_test", "securitySchemes", "profile:read");
        String toolJson = !tools.body().stripLeading().startsWith("{")
                ? tools.body().lines().filter(line -> line.startsWith("data:")).findFirst().orElseThrow().substring(5).trim()
                : tools.body();
        assertThat(mapper.readTree(toolJson).at("/result/tools/0/securitySchemes/0/type").asText()).isEqualTo("oauth2");
        var result = send(client, a, session, "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"tools/call\",\"params\":{\"name\":\"wellfitness_connection_test\",\"arguments\":{}}}");
        assertThat(result.statusCode()).isEqualTo(200);
        assertThat(result.body()).contains("WellFitness MCP connection OK.");
        grants.disconnect(owner.getId());
        assertThat(send(client, a, session, "{\"jsonrpc\":\"2.0\",\"id\":5,\"method\":\"tools/list\"}").statusCode()).isEqualTo(401);
    }

    @Test void discoversAndExecutesAllNineReadToolsWithAccurateStructuredData() throws Exception {
        var fixture = fitnessFixture(owner);
        fitnessFixture(other);
        var rpc = new FitnessRpc(tokens(owner));
        var discovery = rpc.request("tools/list", Map.of()).path("result").path("tools");
        assertThat(discovery.size()).isEqualTo(18); // Existing reads/probe, logging context and seven writes.
        for (JsonNode tool : discovery) {
            boolean write = tool.at("/securitySchemes/0/scopes/0").asText().endsWith(":write");
            assertThat(tool.at("/annotations/readOnlyHint").asBoolean()).isEqualTo(!write);
            assertThat(tool.at("/annotations/destructiveHint").asBoolean()).isEqualTo(write && tool.path("name").asText().startsWith("update_"));
            assertThat(tool.at("/annotations/idempotentHint").asBoolean()).isTrue();
            assertThat(tool.at("/securitySchemes/0/type").asText()).isEqualTo("oauth2");
        }
        var profile = rpc.data("get_fitness_profile", Map.of());
        assertThat(profile.path("goal").asText()).isEqualTo("BUILD_MUSCLE");
        assertThat(profile.toString()).doesNotContain(owner.getEmail(), owner.getName(), "bodyweight", "user_id", "password");
        var plan = rpc.data("get_training_plan", Map.of());
        assertThat(plan.at("/schedule/items/0/label").asText()).isEqualTo("Custom Push");
        assertThat(plan.at("/schedule/items/0/exercise_id").asText()).isEqualTo(fixture.exercise().getId().toString());
        var history = rpc.data("get_workout_history", Map.of());
        assertThat(history.at("/sessions/items").size()).isEqualTo(1);
        assertThat(history.at("/sessions/items/0/volume_kg").decimalValue()).isEqualByComparingTo("200");
        assertThat(history.at("/sessions/items/0/started_at").isTextual()).isTrue();
        var session = rpc.data("get_workout_history", Map.of("session_id", fixture.session().getId().toString()));
        assertThat(session.at("/sets/items/0/reps").asInt()).isEqualTo(10);
        var performance = rpc.data("get_exercise_performance", Map.of("exercise_id", fixture.exercise().getId().toString()));
        assertThat(performance.at("/workout_sets/items").size()).isEqualTo(1);
        assertThat(performance.at("/historical_performances/items").size()).isEqualTo(2);
        assertThat(performance.at("/historical_performances/items/0/performed_at").isNull()).isTrue();
        assertThat(performance.at("/historical_performances/items/0/weight_convention").asText()).isEqualTo("DUMBBELL_PER_HAND");
        assertThat(performance.at("/historical_performances/items/0/reps").asInt()).isEqualTo(12);
        var prs = rpc.data("get_personal_records", Map.of());
        assertThat(prs.at("/records/items").size()).isEqualTo(2); // Incompatible conventions stay separate.
        for (JsonNode row : prs.at("/records/items")) {
            assertThat(row.path("source").asText()).isEqualTo("HISTORICAL");
            assertThat(row.path("achieved_at").isNull()).isTrue();
        }
        var overload = rpc.data("get_progressive_overload", Map.of("exercise_id", fixture.exercise().getId().toString(),
                "set_number", 1, "current_weight_kg", 20, "current_reps", 12));
        assertThat(overload.at("/suggestion/suggestedWeight").decimalValue()).isEqualByComparingTo("22.5");
        var diet = rpc.data("get_diet_history", Map.of());
        assertThat(diet.at("/range_totals/calories").asInt()).isEqualTo(300);
        assertThat(diet.at("/current_daily_targets/calories").asInt()).isEqualTo(2000);
        var weight = rpc.data("get_body_weight_history", Map.of());
        assertThat(weight.path("starting_weight_kg").decimalValue()).isEqualByComparingTo("80");
        assertThat(weight.path("latest_weight_kg").decimalValue()).isEqualByComparingTo("78");
        assertThat(weight.path("total_change_kg").decimalValue()).isEqualByComparingTo("-2");
        assertThat(weight.path("preferred_weight_unit").asText()).isEqualTo("LB");
        assertThat(weight.path("target_weight_kg").decimalValue()).isEqualByComparingTo("75");
        var summary = rpc.data("get_fitness_summary", Map.of());
        assertThat(summary.at("/workouts/completed_sessions").asInt()).isEqualTo(1);
        assertThat(summary.at("/nutrition/calories").asInt()).isEqualTo(300);
        assertThat(workouts.countByUserIdAndStatus(owner.getId(), "COMPLETED")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_daily_usage WHERE user_id=?", Integer.class, owner.getId().toString())).isZero();
    }

    @Test void publicationReviewerSqlAndAllNineRealisticQueriesWorkWithoutPersonalData() throws Exception {
        var root = java.nio.file.Path.of("../mcp-publication");
        String source = java.nio.file.Files.readString(root.resolve("reviewer-fixtures.sql"));
        assertThat(source.stripTrailing()).endsWith("ROLLBACK;");
        assertThat(source).doesNotContain("ON DUPLICATE KEY");
        String passwordA = UUID.randomUUID().toString(), passwordB = UUID.randomUUID().toString();
        var encoder = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(12);
        String sql = source.replace("BCRYPT_HASH_A_PENDING", encoder.encode(passwordA))
                .replace("BCRYPT_HASH_B_PENDING", encoder.encode(passwordB))
                .replace("START TRANSACTION;", "").replace("ROLLBACK;", "");
        // This test context is hardwired to isolated H2. Never connects to application MySQL.
        try (var connection = Objects.requireNonNull(jdbc.getDataSource()).getConnection()) {
            connection.setAutoCommit(false);
            org.springframework.jdbc.datasource.init.ScriptUtils.executeSqlScript(connection,
                    new org.springframework.core.io.ByteArrayResource(sql.getBytes(StandardCharsets.UTF_8)));
            connection.commit();
        }
        var reviewer = users.findByEmail("wf-review-a@example.test").orElseThrow();
        var isolated = users.findByEmail("wf-review-b@example.test").orElseThrow();
        try {
            mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content(mapper.writeValueAsString(Map.of("email", reviewer.getEmail(), "password", passwordA))))
                    .andExpect(status().isOk());
            mvc.perform(post("/api/auth/login").contentType("application/json")
                            .content(mapper.writeValueAsString(Map.of("email", isolated.getEmail(), "password", passwordB))))
                    .andExpect(status().isOk());
            var rpc = new FitnessRpc(tokens(reviewer));
            var queries = mapper.readTree(java.nio.file.Files.readString(root.resolve("review-cases.json")));
            var actual = new LinkedHashMap<String, JsonNode>();
            for (var query : queries.path("positive")) {
                Map<String, Object> args = mapper.convertValue(query.path("arguments"),
                        new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
                var result = rpc.data(query.path("tool").asText(), args);
                assertThat(result.toString()).doesNotContain(reviewer.getEmail(), isolated.getEmail(),
                        "Synthetic Reviewer", "Private B", "password_hash", "access_token", "refresh_token");
                actual.put(query.path("tool").asText(), result);
            }
            assertThat(actual).hasSize(9);
            assertThat(actual.get("get_training_plan").at("/schedule/items/0/label").asText()).isEqualTo("Custom Push");
            assertThat(actual.get("get_workout_history").at("/sessions/items").size()).isEqualTo(1);
            assertThat(actual.get("get_exercise_performance").at("/historical_performances/items").size()).isEqualTo(2);
            assertThat(actual.get("get_personal_records").at("/records/items/0/achieved_at").isNull()).isTrue();
            assertThat(actual.get("get_progressive_overload").at("/suggestion/suggestedWeight").decimalValue()).isEqualByComparingTo("22.5");
            assertThat(actual.get("get_diet_history").at("/range_totals/calories").asInt()).isEqualTo(300);
            assertThat(actual.get("get_body_weight_history").path("total_change_kg").decimalValue()).isEqualByComparingTo("-2");
            assertThat(actual.get("get_body_weight_history").path("target_weight_kg").isNull()).isTrue();
            assertThat(actual.get("get_fitness_summary").at("/workouts/completed_sessions").asInt()).isEqualTo(1);
            var otherRpc = new FitnessRpc(tokens(isolated));
            assertThat(otherRpc.data("get_diet_history", Map.of()).at("/range_totals/calories").asInt()).isEqualTo(500);
            assertThat(otherRpc.request("tools/call", Map.of("name", "get_exercise_performance", "arguments",
                    Map.of("exercise_id", "a4100000-0000-4000-8000-000000000001")))
                    .at("/result/isError").asBoolean()).isTrue();
        } finally {
            accounts.delete(reviewer.getId(), "DELETE");
            accounts.delete(isolated.getId(), "DELETE");
        }
    }

    @Test void paginationDateBoundsAndUndatedOptOutAreApplied() throws Exception {
        var fixture = fitnessFixture(owner);
        var rpc = new FitnessRpc(tokens(owner));
        var a = rpc.data("get_diet_history", Map.of("limit", 1));
        var b = rpc.data("get_diet_history", Map.of("limit", 1, "page", 1));
        assertThat(a.at("/meals/has_more").asBoolean()).isTrue();
        assertThat(a.at("/meals/next_page").asInt()).isEqualTo(1);
        assertThat(a.at("/meals/items/0/food").asText()).isNotEqualTo(b.at("/meals/items/0/food").asText());
        assertThat(b.at("/meals/has_more").asBoolean()).isFalse();
        var historical = rpc.data("get_exercise_performance", Map.of("exercise_id", fixture.exercise().getId().toString(), "limit", 1));
        var next = rpc.data("get_exercise_performance", Map.of("exercise_id", fixture.exercise().getId().toString(), "limit", 1, "historical_page", 1));
        assertThat(historical.at("/historical_performances/has_more").asBoolean()).isTrue();
        assertThat(historical.at("/historical_performances/items/0/performance_id").asText())
                .isNotEqualTo(next.at("/historical_performances/items/0/performance_id").asText());
        var noImports = rpc.data("get_exercise_performance", Map.of("exercise_id", fixture.exercise().getId().toString(), "include_undated", false));
        assertThat(noImports.at("/historical_performances/items").size()).isZero();
        var empty = rpc.data("get_diet_history", Map.of("start_date", LocalDate.now().toString(), "end_date", LocalDate.now().toString()));
        assertThat(empty.at("/meals/items").size()).isZero();
        assertThat(empty.at("/range_totals/meal_count").asInt()).isZero();
        for (Map<String, Object> bad : List.<Map<String, Object>>of(Map.of("limit", 26), Map.of("page", -1),
                Map.of("start_date", "2020-01-01"), Map.of("start_date", "2026-02-30"), Map.of("user_id", other.getId().toString()))) {
            var response = rpc.request("tools/call", Map.of("name", "get_diet_history", "arguments", bad));
            assertThat(response.has("error") || response.at("/result/isError").asBoolean()).isTrue();
        }
    }

    @Test void fitnessReadsAreAccountIsolatedAndPrivateExercisesCannotBeEnumerated() throws Exception {
        var fixture = fitnessFixture(other);
        var rpc = new FitnessRpc(tokens(owner));
        assertThat(rpc.data("get_diet_history", Map.of()).at("/meals/items").size()).isZero();
        assertThat(rpc.data("get_body_weight_history", Map.of()).path("latest_weight_kg").isNull()).isTrue();
        assertThat(rpc.data("get_training_plan", Map.of()).path("plan").isNull()).isTrue();
        assertThat(rpc.data("get_workout_history", Map.of("session_id", fixture.session().getId().toString())).at("/sets/items").size()).isZero();
        assertThat(rpc.data("get_personal_records", Map.of()).at("/records/items").size()).isZero();
        var denied = rpc.request("tools/call", Map.of("name", "get_exercise_performance", "arguments",
                Map.of("exercise_id", fixture.exercise().getId().toString())));
        assertThat(denied.at("/result/isError").asBoolean()).isTrue();
        assertThat(denied.toString()).doesNotContain(fixture.exercise().getName(), other.getEmail());
    }

    @Test void eachToolScopeAndSummaryAllScopesAreEnforced() throws Exception {
        var fixture = fitnessFixture(owner);
        for (String scope : OAuthSettings.READ_SCOPES) {
            var full = tokens(owner);
            var narrowed = json(mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "refresh_token")
                    .param("refresh_token", full.path("refresh_token").asText()).param("resource", RESOURCE).param("scope", scope))
                    .andExpect(status().isOk()).andReturn());
            var rpc = new FitnessRpc(narrowed);
            var allowed = switch (scope) {
                case "profile:read" -> "get_fitness_profile";
                case "workouts:read" -> "get_workout_history";
                case "nutrition:read" -> "get_diet_history";
                default -> "get_body_weight_history";
            };
            rpc.data(allowed, Map.of());
            var denied = rpc.request("tools/call", Map.of("name", "get_fitness_summary", "arguments", Map.of()));
            assertThat(denied.at("/result/structuredContent/error").asText()).isEqualTo("insufficient_scope");
            assertThat(denied.at("/result/_meta/mcp~1www_authenticate").isArray()).isTrue();
            if (!scope.equals("profile:read")) {
                var profile = rpc.request("tools/call", Map.of("name", "get_fitness_profile", "arguments", Map.of()));
                assertThat(profile.at("/result/isError").asBoolean()).isTrue();
            }
            for (String tool : List.of("get_fitness_profile", "get_training_plan", "get_workout_history", "get_exercise_performance",
                    "get_personal_records", "get_progressive_overload", "get_diet_history", "get_body_weight_history", "get_fitness_summary")) {
                String needed = tool.equals("get_fitness_profile") ? "profile:read" : tool.equals("get_diet_history")
                        ? "nutrition:read" : tool.equals("get_body_weight_history") ? "weight:read" : "workouts:read";
                Map<String, Object> arguments = tool.equals("get_exercise_performance") ? Map.of("exercise_id", fixture.exercise().getId().toString())
                        : tool.equals("get_progressive_overload") ? Map.of("exercise_id", fixture.exercise().getId().toString(),
                            "set_number", 1, "current_weight_kg", 20, "current_reps", 10) : Map.of();
                var response = rpc.request("tools/call", Map.of("name", tool, "arguments", arguments));
                if (scope.equals(needed) && !tool.equals("get_fitness_summary"))
                    assertThat(response.at("/result/isError").asBoolean()).as(tool).isFalse();
                else assertThat(response.at("/result/structuredContent/error").asText()).as(tool).isEqualTo("insufficient_scope");
            }
        }
    }

    @Test void importedProgressionUsesOnlyCompatibleLoadsAndMissingBaselinesStayNull() throws Exception {
        var dumbbell = exercises.save(Exercise.builder().name("Imported curl").userId(owner.getId()).equipment("DUMBBELL")
                .muscleGroup("BICEPS").difficulty("BEGINNER").build());
        var barbell = exercises.save(Exercise.builder().name("Imported barbell").userId(owner.getId()).equipment("BARBELL")
                .muscleGroup("CHEST").difficulty("BEGINNER").build());
        imports.save(HistoricalExercisePerformance.builder().userId(owner.getId()).exerciseId(dumbbell.getId())
                .originalExerciseName("Curl").weightKg(new BigDecimal("12.5")).reps(7)
                .weightConvention(WeightConvention.DUMBBELL_PER_HAND).sourceKey(UUID.randomUUID().toString()).build());
        imports.save(HistoricalExercisePerformance.builder().userId(owner.getId()).exerciseId(barbell.getId())
                .originalExerciseName("Bench plates only").weightKg(new BigDecimal("30")).reps(10)
                .weightConvention(WeightConvention.BARBELL_PLATES_ONLY).sourceKey(UUID.randomUUID().toString()).build());
        var rpc = new FitnessRpc(tokens(owner));
        var baseline = rpc.data("get_progressive_overload", Map.of("exercise_id", dumbbell.getId().toString(),
                "set_number", 1, "current_weight_kg", 12.5, "current_reps", 7));
        assertThat(baseline.at("/suggestion/source").asText()).isEqualTo("HISTORICAL");
        assertThat(baseline.at("/suggestion/suggestedWeight").decimalValue()).isEqualByComparingTo("15");
        var incompatible = rpc.data("get_progressive_overload", Map.of("exercise_id", barbell.getId().toString(),
                "set_number", 1, "current_weight_kg", 30, "current_reps", 10));
        assertThat(incompatible.path("suggestion").isNull()).isTrue();
        assertThat(rpc.data("get_exercise_performance", Map.of("exercise_id", barbell.getId().toString()))
                .at("/historical_performances/items").size()).isZero();
        var empty = rpc.data("get_fitness_summary", Map.of());
        assertThat(empty.path("current_daily_targets").isNull()).isTrue();
        assertThat(empty.path("latest_weight").isNull()).isTrue();
        assertThat(empty.at("/workouts/completed_sessions").asInt()).isZero();
        assertThat(workouts.countByUserIdAndStatus(owner.getId(), "ACTIVE")).isZero();
    }

    @Test void fitnessCallsRejectRevokedAndExpiredTokens() throws Exception {
        var active = tokens(owner);
        var rpc = new FitnessRpc(active);
        rpc.data("get_fitness_profile", Map.of());
        grants.disconnect(owner.getId());
        var revoked = send(HttpClient.newHttpClient(), active, rpc.session,
                "{\"jsonrpc\":\"2.0\",\"id\":20,\"method\":\"tools/call\",\"params\":{\"name\":\"get_fitness_profile\",\"arguments\":{}}}");
        assertThat(revoked.statusCode()).isEqualTo(401);
        var next = tokens(owner);
        var grant = authorizations.findByToken(next.path("access_token").asText(), OAuth2TokenType.ACCESS_TOKEN);
        var expired = new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, next.path("access_token").asText(),
                Instant.now().minusSeconds(600), Instant.now().minusSeconds(10), Set.copyOf(OAuthSettings.SCOPES));
        authorizations.save(OAuth2Authorization.from(grant).token(expired,
                metadata -> metadata.putAll(grant.getAccessToken().getMetadata())).build());
        assertThat(send(HttpClient.newHttpClient(), next, null,
                "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}").statusCode()).isEqualTo(401);
    }

    private record FitnessFixture(Exercise exercise, WorkoutSession session) {}
    private FitnessFixture fitnessFixture(User user) {
        user.setGoal("BUILD_MUSCLE"); user.setUnitsWeight("LB"); users.save(user);
        var exercise = exercises.save(Exercise.builder().name("Private dumbbell press " + user.getId()).userId(user.getId())
                .equipment("DUMBBELL").muscleGroup("CHEST").difficulty("BEGINNER").build());
        var date = LocalDate.now().minusDays(2);
        var session = workouts.save(WorkoutSession.builder().userId(user.getId()).status("COMPLETED")
                .startTime(date.atTime(10, 0)).endTime(date.atTime(11, 0)).splitDayLabel("Custom Push")
                .totalVolumeKg(new BigDecimal("200")).build());
        workoutSets.save(WorkoutSet.builder().session(session).exerciseId(exercise.getId()).exerciseName(exercise.getName())
                .setNumber(1).weightKg(new BigDecimal("20")).reps(10).completed(true).loggedAt(date.atTime(10, 5)).build());
        for (int index = 0; index < 2; index++) imports.save(HistoricalExercisePerformance.builder().userId(user.getId())
                .exerciseId(exercise.getId()).originalExerciseName("Dumbbell press").weightKg(new BigDecimal("20"))
                .reps(12).weightConvention(WeightConvention.DUMBBELL_PER_HAND).sourceKey("test:" + UUID.randomUUID()).build());
        imports.save(HistoricalExercisePerformance.builder().userId(user.getId()).exerciseId(exercise.getId())
                .originalExerciseName("Unconfirmed load").weightKg(new BigDecimal("99")).reps(10)
                .weightConvention(WeightConvention.BARBELL_PLATES_ONLY).sourceKey("test:" + UUID.randomUUID()).build());
        personalRecords.save(PersonalRecord.builder().userId(user.getId()).exerciseId(exercise.getId()).exerciseName(exercise.getName())
                .weightKg(new BigDecimal("20")).reps(10).estimated1rm(HistoricalPerformanceService.estimated1rm(new BigDecimal("20"), 10))
                .achievedAt(date.atTime(10, 5)).sessionId(session.getId()).build());
        for (int index = 1; index <= 2; index++) meals.save(MealEntry.builder().userId(user.getId()).loggedDate(date)
                .mealType(MealType.BREAKFAST).foodName("Saved meal " + index).calories(index * 100).proteinGrams(new BigDecimal("10"))
                .carbsGrams(new BigDecimal("20")).fatGrams(new BigDecimal("5")).build());
        targets.save(NutritionTarget.builder().userId(user.getId()).calories(2000).proteinGrams(new BigDecimal("100"))
                .carbsGrams(new BigDecimal("250")).fatGrams(new BigDecimal("60")).build());
        for (int index = 0; index < 2; index++) {
            var weight = new BodyMeasurement(); weight.setUserId(user.getId()); weight.setLoggedDate(date.minusDays(index == 0 ? 8 : 0));
            weight.setWeightKg(new BigDecimal(index == 0 ? "80" : "78")); measurements.save(weight);
        }
        var split = UserSplit.builder().userId(user.getId()).name("Personal split").build();
        var day = SplitDay.builder().split(split).dayOfWeek("MON").label("Custom Push").displayOrder(1).build();
        day.getExercises().add(SplitDayExercise.builder().splitDay(day).exerciseId(exercise.getId()).exerciseName(exercise.getName())
                .displayOrder(1).defaultSets(3).defaultReps(10).build());
        split.getDays().add(day); splits.save(split);
        var plan = new com.wellfitness.features.planning.PersonalizedPlan();
        plan.setId(UUID.randomUUID()); plan.setUserId(user.getId()); plan.setActive(true);
        plan.setRequestHash("0".repeat(64)); plan.setRulesVersion("test"); plan.setActivatedAt(Instant.now());
        plan.setPreferencesJson("{\"targetWeightKg\":75,\"physicalLimitations\":\"private test note\"}");
        plan.setApprovedJson("{}"); personalizedPlans.save(plan);
        return new FitnessFixture(exercise, session);
    }

    private final class FitnessRpc {
        private final JsonNode tokens;
        private final HttpClient client = HttpClient.newHttpClient();
        private final String session;
        private int id = 2;
        FitnessRpc(JsonNode tokens) throws Exception {
            this.tokens = tokens;
            var saved = authorizations.findByToken(tokens.path("access_token").asText(), OAuth2TokenType.ACCESS_TOKEN);
            assertThat(saved).as("Issued token has a persisted grant").isNotNull();
            assertThat(saved.getAccessToken()).as("Issued grant has an access token").isNotNull();
            assertThat(saved.getAccessToken().isInvalidated()).as("Issued grant was not revoked").isFalse();
            assertThat(saved.getAccessToken().isExpired()).as("Issued token has not expired").isFalse();
            assertThat(saved.getAccessToken().isBeforeUse()).as("Issued token is not before its validity window").isFalse();
            assertThatCode(() -> grants.introspect(tokens.path("access_token").asText())).doesNotThrowAnyException();
            var init = send(client, tokens, null, mapper.writeValueAsString(Map.of("jsonrpc", "2.0", "id", 1, "method", "initialize",
                    "params", Map.of("protocolVersion", "2025-11-25", "capabilities", Map.of(), "clientInfo", Map.of("name", "fitness-test", "version", "1")))));
            assertThat(init.statusCode()).isEqualTo(200);
            session = init.headers().firstValue("Mcp-Session-Id").orElseThrow();
            assertThat(send(client, tokens, session, "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}").statusCode()).isEqualTo(202);
        }
        JsonNode request(String method, Map<String, Object> params) throws Exception {
            var response = send(client, tokens, session, mapper.writeValueAsString(Map.of("jsonrpc", "2.0", "id", id++, "method", method, "params", params)));
            assertThat(response.statusCode()).isEqualTo(200);
            String data = response.body().stripLeading().startsWith("{") ? response.body()
                    : response.body().lines().filter(line -> line.startsWith("data:")).findFirst().orElseThrow().substring(5).trim();
            return mapper.readTree(data);
        }
        JsonNode data(String tool, Map<String, Object> args) throws Exception {
            var result = request("tools/call", Map.of("name", tool, "arguments", args));
            assertThat(result.has("error")).as(result.toString()).isFalse();
            assertThat(result.at("/result/isError").asBoolean()).as(result.toString()).isFalse();
            return result.at("/result/structuredContent");
        }
    }

    private HttpResponse<String> send(HttpClient client, JsonNode tokens, String session, String body) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/mcp"))
                .timeout(Duration.ofSeconds(10)).header("Authorization", "Bearer " + tokens.path("access_token").asText())
                .header("Content-Type", "application/json").header("Accept", "application/json, text/event-stream")
                .header("MCP-Protocol-Version", "2025-11-25");
        if (session != null) builder.header("Mcp-Session-Id", session);
        return client.send(builder.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private User createUser(boolean verified) {
        return users.save(User.builder().name("OAuth test").email(UUID.randomUUID() + "@example.test")
                .emailVerified(verified).timeZone(ZoneId.systemDefault().getId()).build());
    }
    private String bearer(User user) { return "Bearer " + jwt.generateToken(user.getId(), user.getEmail()); }
    private String challenge() throws Exception { return Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(StandardCharsets.US_ASCII))); }
    private MvcResult authorize(User user, String method, String resource, String callback) throws Exception {
        var request = get("/oauth2/authorize").queryParam("response_type", "code").queryParam("client_id", CLIENT)
                .queryParam("redirect_uri", callback).queryParam("scope", String.join(" ", OAuthSettings.SCOPES))
                .queryParam("state", UUID.randomUUID().toString()).queryParam("resource", resource)
                .queryParam("code_challenge", challenge()).queryParam("code_challenge_method", method);
        if (user != null) request.with(user(user.getId().toString()));
        return mvc.perform(request).andReturn();
    }
    private String code(User user) throws Exception {
        // Clear only this user's remembered consent to exercise consent on each fresh grant.
        jdbc.update("DELETE FROM oauth2_authorization_consent WHERE principal_name=?", user.getId().toString());
        var start = authorize(user, "S256", RESOURCE, CALLBACK);
        assertThat(start.getResponse().getStatus()).isEqualTo(302);
        String state = query(start.getResponse().getRedirectedUrl(), "state");
        var accepted = mvc.perform(post("/oauth2/authorize").with(user(user.getId().toString())).with(csrf())
                .param("client_id", CLIENT).param("state", state).param("scope", OAuthSettings.SCOPES.toArray(String[]::new)))
                .andExpect(status().is3xxRedirection()).andReturn();
        return Objects.requireNonNull(query(accepted.getResponse().getRedirectedUrl(), "code"));
    }
    private org.springframework.test.web.servlet.ResultActions token(String code, String verifier, String resource) throws Exception {
        return mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "authorization_code")
                .param("code", code).param("redirect_uri", CALLBACK).param("code_verifier", verifier).param("resource", resource));
    }
    private org.springframework.test.web.servlet.ResultActions refresh(String token) throws Exception {
        return mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "refresh_token")
                .param("refresh_token", token).param("resource", RESOURCE));
    }
    private JsonNode tokens(User user) throws Exception { return json(token(code(user), VERIFIER, RESOURCE).andExpect(status().isOk()).andReturn()); }

    private JsonNode scopedTokens(User account, List<String> scopes) throws Exception {
        jdbc.update("DELETE FROM oauth2_authorization_consent WHERE principal_name=?", account.getId().toString());
        var begin = mvc.perform(get("/oauth2/authorize").with(user(account.getId().toString()))
                .queryParam("response_type", "code").queryParam("client_id", CLIENT).queryParam("redirect_uri", CALLBACK)
                .queryParam("scope", String.join(" ", scopes)).queryParam("state", UUID.randomUUID().toString())
                .queryParam("resource", RESOURCE).queryParam("code_challenge", challenge()).queryParam("code_challenge_method", "S256"))
                .andExpect(status().is3xxRedirection()).andReturn();
        String location = begin.getResponse().getRedirectedUrl();
        if (query(location, "code") == null) {
            location = mvc.perform(post("/oauth2/authorize").with(user(account.getId().toString())).with(csrf())
                    .param("client_id", CLIENT).param("state", query(location, "state"))
                    .param("scope", scopes.toArray(String[]::new))).andExpect(status().is3xxRedirection())
                    .andReturn().getResponse().getRedirectedUrl();
        }
        return json(token(query(location, "code"), VERIFIER, RESOURCE).andExpect(status().isOk()).andReturn());
    }

    private Map<String, Object> mealArguments() {
        return new LinkedHashMap<>(Map.of("request_id", UUID.randomUUID().toString(), "logged_date", LocalDate.now().toString(),
                "meal_type", "BREAKFAST", "food_name", "Test oats", "calories", 300, "protein_grams", 12,
                "nutrition_source", "ESTIMATED"));
    }
    @Test void discoveryPublishesOptionalMicronutrientsWithoutChangingExistingToolPermissions() throws Exception {
        var rpc = new FitnessRpc(tokens(owner));
        var discovery = rpc.request("tools/list", Map.of()).at("/result/tools");
        String schemaSnapshot = System.getenv("WELLFITNESS_MCP_SCHEMA_SNAPSHOT");
        if (schemaSnapshot != null && !schemaSnapshot.isBlank()) {
            java.nio.file.Files.writeString(java.nio.file.Path.of(schemaSnapshot),
                    mapper.writerWithDefaultPrettyPrinter().writeValueAsString(Map.of("tools", discovery)));
        }
        for (JsonNode step : discovery.findValues("multipleOf")) {
            assertThat(step.decimalValue()).as("No tool may reintroduce the fractional nutrition constraint")
                    .isNotEqualByComparingTo("0.1");
        }
        for (String name : List.of("add_meal_entry", "update_meal_entry", "update_nutrition_targets", "get_diet_history")) {
            JsonNode tool = java.util.stream.StreamSupport.stream(discovery.spliterator(), false)
                    .filter(row -> name.equals(row.path("name").asText())).findFirst().orElseThrow();
            boolean write = !name.equals("get_diet_history");
            assertThat(tool.at("/securitySchemes/0/scopes/0").asText())
                    .isEqualTo(write ? "nutrition:write" : "nutrition:read");
            assertThat(tool.at("/annotations/readOnlyHint").asBoolean()).isEqualTo(!write);
            assertThat(tool.at("/annotations/idempotentHint").asBoolean()).isTrue();
            if (write) {
                for (String field : List.of("protein_grams", "carbs_grams", "fat_grams")) {
                    var schema = tool.at("/inputSchema/properties/" + field);
                    assertThat(schema.path("type").asText()).isEqualTo("number");
                    assertThat(schema.has("multipleOf")).isFalse();
                    assertThat(schema.path("minimum").decimalValue()).isEqualByComparingTo(
                            name.equals("update_nutrition_targets") ? "0.1" : "0");
                    assertThat(schema.path("maximum").asInt()).isEqualTo(1000);
                }
                if (name.equals("update_nutrition_targets")) continue;
                assertThat(tool.at("/inputSchema/properties/grams").has("multipleOf")).isFalse();
                assertThat(tool.at("/inputSchema/properties/grams/minimum").decimalValue()).isEqualByComparingTo("0.1");
                assertThat(tool.at("/inputSchema/properties/grams/maximum").asInt()).isEqualTo(5000);
                var nutrients = tool.at("/inputSchema/properties/nutrients");
                assertThat(nutrients.path("properties").size()).isEqualTo(10);
                assertThat(nutrients.at("/properties/IRON/properties/amount/type").toString()).contains("number", "null");
                assertThat(nutrients.path("additionalProperties").asBoolean()).isFalse();
                assertThat(tool.at("/inputSchema/required").toString()).doesNotContain("nutrients");
            } else {
                assertThat(tool.at("/inputSchema/properties/include_nutrients/type").asText()).isEqualTo("boolean");
                assertThat(tool.at("/inputSchema/required").toString()).doesNotContain("include_nutrients");
            }
        }
    }

    private void accountClock(String instant) {
        var now = Instant.parse(instant);
        doAnswer(call -> now.atZone(call.getArgument(0, ZoneId.class)).toLocalDate())
                .when(accountDates).today(any(ZoneId.class));
    }

    @Test void indianMidnightUsesAccountDateForMealsReadsMicronutrientsSummaryAndRetries() throws Exception {
        owner.setTimeZone("Asia/Kolkata"); users.save(owner);
        other.setTimeZone("UTC"); users.save(other);
        accountClock("2030-12-31T18:30:00Z");
        var rpc = new FitnessRpc(tokens(owner));
        var foreign = new FitnessRpc(tokens(other));
        var args = changed(mealArguments(), "logged_date", "2031-01-01");
        args = changed(args, "nutrients", Map.of("IRON", Map.of("amount",1.2,"unit","mg","source","USER_PROVIDED")));
        var saved = rpc.data("add_meal_entry",args);
        assertThat(rpc.data("add_meal_entry",args)).isEqualTo(saved);
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(),LocalDate.of(2031,1,1))).hasSize(1);
        var history = rpc.data("get_diet_history",Map.of("include_nutrients",true));
        assertThat(history.at("/range/end_date").asText()).isEqualTo("2031-01-01");
        assertThat(history.at("/range/time_zone").asText()).isEqualTo("Asia/Kolkata");
        assertThat(history.at("/range/date_basis").asText()).isEqualTo("user_local");
        assertThat(history.at("/meals/items/0/date").asText()).isEqualTo("2031-01-01");
        assertThat(history.at("/meals/items/0/nutrients/IRON/amount").decimalValue()).isEqualByComparingTo("1.2");
        assertThat(history.has("nutrient_insights")).isTrue();
        assertThat(rpc.data("get_fitness_summary",Map.of()).at("/nutrition/meal_count").asInt()).isEqualTo(1);
        var profile = rpc.data("get_fitness_profile",Map.of());
        assertThat(profile.path("time_zone").asText()).isEqualTo("Asia/Kolkata");
        assertThat(profile.path("local_date").asText()).isEqualTo("2031-01-01");
        assertThat(foreign.data("get_diet_history",Map.of()).at("/range/end_date").asText()).isEqualTo("2030-12-31");
        assertThat(foreign.data("get_diet_history",Map.of()).at("/meals/items")).isEmpty();
        rejected(foreign.request("tools/call",Map.of("name","add_meal_entry","arguments",args)));
        rejected(rpc.request("tools/call",Map.of("name","add_meal_entry","arguments",
                changed(changed(args,"request_id",UUID.randomUUID().toString()),"logged_date","2031-01-02"))));
        var update = changed(changed(args,"request_id",UUID.randomUUID().toString()),"entry_id",saved.path("entry_id").asText());
        assertThat(rpc.data("update_meal_entry",update).path("entry_id")).isEqualTo(saved.path("entry_id"));
        // Existing receipts must still replay if a later timezone preference makes that date future-local.
        owner.setTimeZone("UTC"); users.save(owner);
        assertThat(rpc.data("add_meal_entry",args)).isEqualTo(saved);
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(),LocalDate.of(2031,1,1))).hasSize(1);
    }

    @Test void indianDateBecomesValidExactlyAtLocalMidnightWithoutLeavingFailedWriteReceipts() throws Exception {
        owner.setTimeZone("Asia/Kolkata"); users.save(owner);
        accountClock("2030-12-31T18:29:59.999Z");
        var rpc = new FitnessRpc(tokens(owner));
        var args = changed(mealArguments(),"logged_date","2031-01-01");
        rejected(rpc.request("tools/call",Map.of("name","add_meal_entry","arguments",args)));
        rejected(rpc.request("tools/call",Map.of("name","get_diet_history","arguments",Map.of("end_date","2031-01-01"))));
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(),LocalDate.of(2031,1,1))).isEmpty();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM mcp_write_receipts WHERE user_id=?",Integer.class,owner.getId().toString())).isZero();
        accountClock("2030-12-31T18:30:00Z");
        rpc.data("add_meal_entry",args);
        assertThat(rpc.data("get_diet_history",Map.of("start_date","2031-01-01","end_date","2031-01-01"))
                .at("/range_totals/meal_count").asInt()).isEqualTo(1);
    }

    @Test void utcMidnightDoesNotAdvanceTheDayForAnAccountWestOfUtc() throws Exception {
        owner.setTimeZone("America/Los_Angeles"); users.save(owner);
        accountClock("2031-01-01T07:59:59.999Z");
        var rpc = new FitnessRpc(tokens(owner));
        var args = changed(mealArguments(),"logged_date","2031-01-01");
        assertThat(rpc.data("get_diet_history",Map.of()).at("/range/end_date").asText()).isEqualTo("2030-12-31");
        rejected(rpc.request("tools/call",Map.of("name","add_meal_entry","arguments",args)));
        accountClock("2031-01-01T08:00:00Z");
        rpc.data("add_meal_entry",args);
        assertThat(rpc.data("get_diet_history",Map.of()).at("/range_totals/meal_count").asInt()).isEqualTo(1);
    }

    @Test void decimalNutritionWritesAcceptTenthsAndRejectExcessPrecisionWithoutDoubleCounting() throws Exception {
        var rpc = new FitnessRpc(tokens(owner));
        var args = mealArguments();
        args.put("protein_grams", 12.6); args.put("fat_grams", 10.6); args.put("carbs_grams", 9.8);
        args.put("nutrients", Map.of("IRON", Map.of("amount", 2.345, "unit", "mg", "source", "USER_PROVIDED")));
        var added = rpc.data("add_meal_entry", args);
        assertThat(added.path("protein_g").decimalValue()).isEqualByComparingTo("12.6");
        assertThat(added.path("fat_g").decimalValue()).isEqualByComparingTo("10.6");
        assertThat(rpc.data("add_meal_entry", args)).isEqualTo(added);
        var update = changed(changed(changed(args, "entry_id", added.path("entry_id").asText()),
                "request_id", UUID.randomUUID().toString()), "calories", 350);
        var updated = rpc.data("update_meal_entry", update);
        assertThat(rpc.data("update_meal_entry", update)).isEqualTo(updated);
        assertThat(updated.at("/nutrients/IRON/amount").decimalValue()).isEqualByComparingTo("2.345");
        var goals = Map.<String,Object>of("request_id", UUID.randomUUID().toString(),
                "protein_grams", 12.6, "fat_grams", 10.6, "carbs_grams", 9.8);
        var target = rpc.data("update_nutrition_targets", goals);
        assertThat(target.at("/daily_targets/proteinGrams").decimalValue()).isEqualByComparingTo("12.6");
        assertThat(target.at("/daily_targets/fatGrams").decimalValue()).isEqualByComparingTo("10.6");
        assertThat(rpc.data("update_nutrition_targets", goals)).isEqualTo(target);
        // Exercise the other problematic tenths through the real authenticated HTTP transport.
        update = changed(changed(changed(changed(update, "request_id", UUID.randomUUID().toString()),
                "protein_grams", 1.1), "carbs_grams", 2.4), "fat_grams", 15.6);
        updated = rpc.data("update_meal_entry", update);
        assertThat(updated.path("protein_g").decimalValue()).isEqualByComparingTo("1.1");
        assertThat(updated.path("carbs_g").decimalValue()).isEqualByComparingTo("2.4");
        assertThat(updated.path("fat_g").decimalValue()).isEqualByComparingTo("15.6");
        assertThat(rpc.data("update_meal_entry", update)).isEqualTo(updated);
        for (String field : List.of("protein_grams", "carbs_grams", "fat_grams")) {
            for (double invalid : List.of(12.61, -0.1, 1000.1)) {
                rejected(rpc.request("tools/call", Map.of("name", "add_meal_entry", "arguments",
                        changed(changed(args, "request_id", UUID.randomUUID().toString()), field, invalid))));
            }
        }
        rejected(rpc.request("tools/call", Map.of("name", "update_nutrition_targets", "arguments",
                changed(changed(goals, "request_id", UUID.randomUUID().toString()), "protein_grams", 12.61))));
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).hasSize(1);
        assertThat(rpc.data("get_diet_history", Map.of()).at("/range_totals/calories").asInt()).isEqualTo(350);
    }

    @Test void micronutrientWritesShareDiaryAndRemainIdempotentScopedAndAccountIsolated() throws Exception {
        var rpc = new FitnessRpc(tokens(owner));
        var args = mealArguments();
        args.put("nutrients",Map.of("IRON",Map.of("amount",2.345,"unit","mg","source","AI_ESTIMATED"),
                "VITAMIN_B12",Map.of("amount",0.0024,"unit","mg","source","USER_PROVIDED")));
        var first=rpc.data("add_meal_entry",args);
        assertThat(first.at("/nutrients/IRON/amount").decimalValue()).isEqualByComparingTo("2.345");
        assertThat(first.at("/nutrients/VITAMIN_B12/amount").decimalValue()).isEqualByComparingTo("2.4");
        assertThat(rpc.data("add_meal_entry",args)).isEqualTo(first);
        var reordered = new LinkedHashMap<String,Object>();
        reordered.put("source", "AI_ESTIMATED"); reordered.put("unit", "mg"); reordered.put("amount", 2.345);
        assertThat(rpc.data("add_meal_entry", changed(args, "nutrients", Map.of("VITAMIN_B12",
                Map.of("source", "USER_PROVIDED", "unit", "mg", "amount", 0.0024), "IRON", reordered)))).isEqualTo(first);
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(),LocalDate.now())).hasSize(1);
        var update=changed(changed(args,"entry_id",first.path("entry_id").asText()),"request_id",UUID.randomUUID().toString());
        update.put("nutrients",Map.of("IRON",Map.of("amount",4.5,"unit","mg","source","USER_PROVIDED")));
        rpc.data("update_meal_entry",update);
        mvc.perform(get("/api/diet/nutrients").header("Authorization",bearer(owner))
                .queryParam("start",LocalDate.now().toString()).queryParam("end",LocalDate.now().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.nutrients[5].recordedTotal").value(4.5));
        mvc.perform(put("/api/diet/nutrients/settings").header("Authorization",bearer(owner)).contentType("application/json")
                .content(mapper.writeValueAsString(Map.of("userId",other.getId().toString(),"age",28,"referenceSex","MALE","referenceStandard","ICMR_IN","lifeStage","NONE_REPORTED"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.userId").doesNotExist());
        mvc.perform(get("/api/diet/nutrients/settings").header("Authorization",bearer(other)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.referenceStandard").value("UNSPECIFIED"));
        var diary=rpc.data("get_diet_history",Map.of("include_nutrients",true,"start_date",LocalDate.now().toString(),"end_date",LocalDate.now().toString()));
        assertThat(diary.at("/range_totals/calories").asInt()).isEqualTo(300);
        assertThat(diary.at("/meals/items/0/nutrients/IRON/amount").decimalValue()).isEqualByComparingTo("4.5");
        assertThat(diary.path("nutrient_insights").toString()).contains("averageOnRecordedDays","knownEntries","Low recorded intake");
        var historical = rpc.data("get_diet_history", Map.of("include_nutrients", true,
                "start_date", LocalDate.now().minusDays(6).toString(), "end_date", LocalDate.now().toString()));
        var iron = java.util.stream.StreamSupport.stream(historical.at("/nutrient_insights/nutrients").spliterator(), false)
                .filter(row -> "IRON".equals(row.path("nutrient").asText())).findFirst().orElseThrow();
        assertThat(iron.path("recordedTotal").decimalValue()).isEqualByComparingTo("4.5");
        assertThat(iron.path("averageOnRecordedDays").decimalValue()).isEqualByComparingTo("4.5");
        assertThat(iron.path("daysWithData").asInt()).isEqualTo(1);
        assertThat(iron.at("/currentDailyReference/amount").decimalValue()).isPositive();
        assertThat(meals.findById(UUID.fromString(first.path("entry_id").asText())).orElseThrow()
                .getNutrients().get(com.wellfitness.features.diet.nutrients.Nutrient.IRON).amount()).isEqualByComparingTo("4.5");
        var otherRpc=new FitnessRpc(tokens(other));
        rejected(otherRpc.request("tools/call",Map.of("name","update_meal_entry","arguments",changed(update,"request_id",UUID.randomUUID().toString()))));
        assertThat(otherRpc.data("get_diet_history",Map.of("include_nutrients",true)).at("/meals/items").size()).isZero();
        for(var invalid:List.of(Map.of("IRON",Map.of("amount",-1,"unit","mg")),Map.of("IRON",Map.of("amount","2.5","unit","mg")),
                Map.of("IRON",Map.of("amount",1,"unit","mg","source","DATABASE")),Map.of("VITAMIN_A",Map.of("amount",1,"unit","mg")))) {
            rejected(rpc.request("tools/call",Map.of("name","add_meal_entry","arguments",changed(changed(args,"request_id",UUID.randomUUID().toString()),"nutrients",invalid))));
        }
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(),LocalDate.now())).hasSize(1);
        var readonly=new FitnessRpc(scopedTokens(owner,List.of("nutrition:read")));
        rejected(readonly.request("tools/call",Map.of("name","add_meal_entry","arguments",changed(args,"request_id",UUID.randomUUID().toString()))));
    }
    private static Map<String, Object> changed(Map<String, Object> args, String key, Object value) {
        var copy = new LinkedHashMap<>(args); copy.put(key, value); return copy;
    }
    private static void rejected(JsonNode rpc) {
        assertThat(rpc.has("error") || rpc.at("/result/isError").asBoolean()).as(rpc.toString()).isTrue();
    }

    @Test void nutritionWritesRetryOnceAndCorrectionsDoNotDoubleCountCalories() throws Exception {
        var rpc = new FitnessRpc(tokens(owner));
        var args = mealArguments();
        var first = rpc.data("add_meal_entry", args);
        assertThat(rpc.data("add_meal_entry", args)).isEqualTo(first);
        rejected(rpc.request("tools/call", Map.of("name", "add_meal_entry", "arguments", changed(args, "calories", 400))));
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).hasSize(1);
        var update = changed(changed(args, "request_id", UUID.randomUUID().toString()), "entry_id", first.path("entry_id").asText());
        update.put("calories", 450); update.put("protein_grams", 18);
        var corrected = rpc.data("update_meal_entry", update);
        assertThat(corrected.at("/daily_totals/calories").asInt()).isEqualTo(450);
        assertThat(rpc.data("update_meal_entry", update)).isEqualTo(corrected);
        var diary = rpc.data("get_diet_history", Map.of());
        assertThat(diary.at("/range_totals/calories").asInt()).isEqualTo(450);
        assertThat(diary.at("/meals/items/0/nutrition_source").asText()).isEqualTo("ESTIMATED");
        assertThat(diary.at("/meals/items/0/verification_basis").asText()).isEqualTo("UNVERIFIED");
        assertThat(diary.at("/meals/items/0/carbs_g").isNull()).isTrue();
        // Identical food can genuinely be consumed again: a distinct intent remains a separate entry.
        rpc.data("add_meal_entry", changed(args, "request_id", UUID.randomUUID().toString()));
        assertThat(rpc.data("get_diet_history", Map.of()).at("/range_totals/calories").asInt()).isEqualTo(750);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_daily_usage WHERE user_id=?", Integer.class, owner.getId().toString())).isZero();
    }

    @Test void targetUpdatesPreserveOmittedMacrosAndUseAbsoluteCalories() throws Exception {
        targets.save(NutritionTarget.builder().userId(owner.getId()).calories(2000).proteinGrams(new BigDecimal("100"))
                .carbsGrams(new BigDecimal("250")).fatGrams(new BigDecimal("60")).build());
        var rpc = new FitnessRpc(scopedTokens(owner, List.of("nutrition:write")));
        var args = Map.<String, Object>of("request_id", UUID.randomUUID().toString(), "calories", 2200);
        assertThat(rpc.data("update_nutrition_targets", args).at("/daily_targets/calories").asInt()).isEqualTo(2200);
        rpc.data("update_nutrition_targets", args);
        var target = targets.findById(owner.getId()).orElseThrow();
        assertThat(target.getCalories()).isEqualTo(2200);
        assertThat(target.getProteinGrams()).isEqualByComparingTo("100");
        rejected(rpc.request("tools/call", Map.of("name", "update_nutrition_targets", "arguments", Map.of("request_id", UUID.randomUUID().toString()))));
    }

    @Test void productDecimalQuantitiesReachServerLookupExactlyOncePerIntent() throws Exception {
        String barcode = "12345678";
        var rpc = new FitnessRpc(tokens(owner));
        org.mockito.Mockito.when(products.lookup(org.mockito.ArgumentMatchers.eq(barcode), org.mockito.ArgumentMatchers.any()))
                .thenReturn(new McpProductNutrition.Product("Synthetic product", 20, BigDecimal.ONE,
                        BigDecimal.ONE, BigDecimal.ONE, "https://world.openfoodfacts.org/product/" + barcode));
        for (double quantity : new double[]{12.6, 10.6, 1.1, 2.4, 15.6}) {
            var args = Map.<String,Object>of("request_id", UUID.randomUUID().toString(),
                    "logged_date", LocalDate.now().toString(), "meal_type", "LUNCH",
                    "nutrition_source", "VERIFIED_PRODUCT", "barcode", barcode, "grams", quantity);
            var result = rpc.data("add_meal_entry", args);
            assertThat(result.path("entry_id").asText()).isNotBlank();
            assertThat(rpc.data("add_meal_entry", args)).isEqualTo(result);
            org.mockito.Mockito.verify(products).lookup(barcode, BigDecimal.valueOf(quantity));
        }
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).hasSize(5);
    }

    @Test void productVerificationIsServerDerivedAndLookupFailureDoesNotSaveOrConsumeRequestKey() throws Exception {
        String barcode = "12345678";
        var rpc = new FitnessRpc(tokens(owner));
        var args = Map.<String, Object>of("request_id", UUID.randomUUID().toString(), "logged_date", LocalDate.now().toString(),
                "meal_type", "LUNCH", "nutrition_source", "VERIFIED_PRODUCT", "barcode", barcode, "grams", 150);
        org.mockito.Mockito.when(products.lookup(org.mockito.ArgumentMatchers.eq(barcode), org.mockito.ArgumentMatchers.any()))
                .thenThrow(new IllegalArgumentException("Product unavailable"));
        rejected(rpc.request("tools/call", Map.of("name", "add_meal_entry", "arguments", args)));
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).isEmpty();
        org.mockito.Mockito.when(products.lookup(org.mockito.ArgumentMatchers.eq(barcode), org.mockito.ArgumentMatchers.any()))
                .thenReturn(new McpProductNutrition.Product("Packaged oats", 225, new BigDecimal("9"), null, new BigDecimal("4.5"),
                        "https://world.openfoodfacts.org/product/" + barcode));
        rejected(rpc.request("tools/call", Map.of("name", "add_meal_entry", "arguments", changed(args, "calories", 1))));
        var result = rpc.data("add_meal_entry", args);
        assertThat(result.path("calories").asInt()).isEqualTo(225);
        assertThat(result.path("verification_basis").asText()).isEqualTo("PRODUCT_DATABASE_MATCH");
        assertThat(result.path("carbs_g").isNull()).isTrue();
        assertThat(rpc.data("add_meal_entry", args)).isEqualTo(result);
        // An ordinary app edit cannot retain the previous database verification.
        mvc.perform(put("/api/diet/entries/" + result.path("entry_id").asText()).header("Authorization", bearer(owner))
                        .contentType("application/json").content(mapper.writeValueAsString(Map.of("loggedDate", LocalDate.now().toString(),
                                "mealType", "LUNCH", "foodName", "Edited food", "calories", 200))))
                .andExpect(status().isOk());
        assertThat(meals.findById(UUID.fromString(result.path("entry_id").asText())).orElseThrow().getNutritionSource()).isEqualTo("UNKNOWN");
    }

    @Test void readOnlyGrantCannotWriteOrEscalateThroughRefreshAndSummaryStillNeedsOnlyReadScopes() throws Exception {
        var tokens = scopedTokens(owner, OAuthSettings.READ_SCOPES);
        var rpc = new FitnessRpc(tokens);
        for (var tool : List.of("add_meal_entry", "update_meal_entry", "update_nutrition_targets", "create_exercise", "update_exercise", "log_workout_set", "update_workout_set")) {
            var id = UUID.randomUUID().toString();
            Map<String, Object> arguments = switch (tool) {
                case "add_meal_entry" -> mealArguments();
                case "update_meal_entry" -> changed(mealArguments(), "entry_id", id);
                case "update_nutrition_targets" -> Map.of("request_id", id, "calories", 2000);
                case "create_exercise" -> Map.of("request_id", id, "name", "Test", "muscle_group", "BACK", "equipment", "CABLE", "difficulty", "BEGINNER");
                case "update_exercise" -> Map.of("request_id", id, "exercise_id", id, "name", "Test");
                case "log_workout_set" -> Map.of("request_id", id, "session_id", id, "exercise_id", id, "set_number", 1, "weight_kg", 20, "reps", 8);
                default -> Map.of("request_id", id, "set_id", id, "weight_kg", 20, "reps", 8);
            };
            var response = rpc.request("tools/call", Map.of("name", tool, "arguments", arguments));
            assertThat(response.at("/result/structuredContent/error").asText()).isEqualTo("insufficient_scope");
        }
        rpc.data("get_fitness_summary", Map.of());
        mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "refresh_token")
                        .param("refresh_token", tokens.path("refresh_token").asText()).param("resource", RESOURCE).param("scope", "nutrition:write"))
                .andExpect(status().isBadRequest());
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).isEmpty();
    }

    @Test void writeConsentIsExplicitAndUncheckedWhileReadChoicesRemainChecked() throws Exception {
        var response = mvc.perform(get("/oauth2/consent").with(user(owner.getId().toString())).param("client_id", CLIENT)
                        .param("state", "test-consent").param("scope", "profile:read nutrition:write workouts:write"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(response).contains("value=\"profile:read\" checked", "value=\"nutrition:write\"><span>", "value=\"workouts:write\"><span>", "Optional: can change");
        assertThat(response).doesNotContain("value=\"nutrition:write\" checked", "value=\"workouts:write\" checked");
    }

    @Test void exercisesArePrivateAndUpdatesCannotRewriteGlobalOrForeignExercises() throws Exception {
        var rpc = new FitnessRpc(tokens(owner));
        var create = Map.<String, Object>of("request_id", UUID.randomUUID().toString(), "name", "Private row " + UUID.randomUUID(),
                "muscle_group", "BACK", "equipment", "DUMBBELL", "difficulty", "BEGINNER");
        var result = rpc.data("create_exercise", create);
        assertThat(rpc.data("create_exercise", create)).isEqualTo(result);
        UUID id = UUID.fromString(result.path("exercise_id").asText());
        assertThat(exercises.findById(id).orElseThrow().getUserId()).isEqualTo(owner.getId());
        rejected(rpc.request("tools/call", Map.of("name", "create_exercise", "arguments", changed(create, "request_id", UUID.randomUUID().toString()))));
        var patch = Map.<String, Object>of("request_id", UUID.randomUUID().toString(), "exercise_id", id.toString(), "difficulty", "ADVANCED");
        rpc.data("update_exercise", patch);
        assertThat(exercises.findById(id).orElseThrow().getDifficulty()).isEqualTo("ADVANCED");
        var foreign = new FitnessRpc(tokens(other));
        rejected(foreign.request("tools/call", Map.of("name", "update_exercise", "arguments", patch)));
        var global = exercises.save(Exercise.builder().name("Global " + UUID.randomUUID()).muscleGroup("BACK").equipment("CABLE").difficulty("BEGINNER").build());
        rejected(rpc.request("tools/call", Map.of("name", "update_exercise", "arguments", changed(patch, "exercise_id", global.getId().toString()))));
        rejected(rpc.request("tools/call", Map.of("name", "update_exercise", "arguments", changed(patch, "equipment", "MACHINE"))));
        assertThat(foreign.data("get_workout_logging_context", Map.of("search", create.get("name"))).path("exercises")).isEmpty();
    }

    @Test void loggedSetsAreUniqueAndCompletedSetCorrectionsRecalculateVolumeAndPrWithoutChangingDates() throws Exception {
        var exercise = exercises.save(Exercise.builder().name("Correction test " + UUID.randomUUID()).userId(owner.getId())
                .equipment("DUMBBELL").muscleGroup("CHEST").difficulty("BEGINNER").build());
        var session = workoutService.startSession(owner.getId(), null);
        var rpc = new FitnessRpc(tokens(owner));
        var args = Map.<String, Object>of("request_id", UUID.randomUUID().toString(), "session_id", session.getId().toString(),
                "exercise_id", exercise.getId().toString(), "set_number", 1, "weight_kg", 40, "reps", 10);
        var first = rpc.data("log_workout_set", args);
        assertThat(rpc.data("log_workout_set", args)).isEqualTo(first);
        rejected(rpc.request("tools/call", Map.of("name", "log_workout_set", "arguments", changed(args, "request_id", UUID.randomUUID().toString()))));
        rpc.data("log_workout_set", changed(changed(changed(args, "request_id", UUID.randomUUID().toString()), "set_number", 2), "weight_kg", 30));
        var context = rpc.data("get_workout_logging_context", Map.of("search", exercise.getName()));
        assertThat(context.path("active_session_id").asText()).isEqualTo(session.getId().toString());
        assertThat(context.path("active_sets")).hasSize(2);
        assertThat(first.path("weight_convention").asText()).isEqualTo("DUMBBELL_PER_HAND");
        var finished = workoutService.endSession(owner.getId(), session.getId());
        var originalEnd = workouts.findById(finished.getId()).orElseThrow().getEndTime();
        var row = workoutSets.findById(UUID.fromString(first.path("set_id").asText())).orElseThrow();
        var originalLogged = row.getLoggedAt();
        var patch = Map.<String, Object>of("request_id", UUID.randomUUID().toString(), "set_id", row.getId().toString(), "weight_kg", 20, "reps", 5);
        var corrected = rpc.data("update_workout_set", patch);
        assertThat(corrected.path("session_volume_kg").decimalValue()).isEqualByComparingTo("400");
        assertThat(rpc.data("update_workout_set", patch)).isEqualTo(corrected);
        assertThat(workoutSets.findById(row.getId()).orElseThrow().getLoggedAt()).isEqualTo(originalLogged);
        assertThat(workouts.findById(session.getId()).orElseThrow().getEndTime()).isEqualTo(originalEnd);
        assertThat(personalRecords.findByUserIdAndExerciseId(owner.getId(), exercise.getId()).orElseThrow().getWeightKg()).isEqualByComparingTo("30");
        assertThat(workoutSets.findBySessionIdOrderByLoggedAtAsc(session.getId())).hasSize(2);
        var foreign = new FitnessRpc(tokens(other));
        rejected(foreign.request("tools/call", Map.of("name", "update_workout_set", "arguments", changed(patch, "request_id", UUID.randomUUID().toString()))));
        rejected(foreign.request("tools/call", Map.of("name", "log_workout_set", "arguments", changed(changed(args, "request_id", UUID.randomUUID().toString()), "set_number", 3))));
    }

    @Test void mealWritesCannotUseAnotherAccountsEntryOrCallerSuppliedIdentity() throws Exception {
        var ownerRpc = new FitnessRpc(tokens(owner));
        var args = mealArguments();
        var entry = ownerRpc.data("add_meal_entry", args).path("entry_id").asText();
        var otherRpc = new FitnessRpc(tokens(other));
        var patch = changed(changed(args, "request_id", UUID.randomUUID().toString()), "entry_id", entry);
        rejected(otherRpc.request("tools/call", Map.of("name", "update_meal_entry", "arguments", patch)));
        rejected(otherRpc.request("tools/call", Map.of("name", "add_meal_entry", "arguments", changed(args, "user_id", owner.getId().toString()))));
        assertThat(meals.findById(UUID.fromString(entry)).orElseThrow().getCalories()).isEqualTo(300);
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(other.getId(), LocalDate.now())).isEmpty();
    }

    @Test void invalidNutritionInputsNeverWrite() throws Exception {
        var rpc = new FitnessRpc(tokens(owner));
        var args = mealArguments();
        for (var bad : List.of(changed(args, "calories", -1), changed(args, "calories", 1.5), changed(args, "calories", "300"),
                changed(args, "protein_grams", 1001), changed(args, "protein_grams", 1.23), changed(args, "food_name", " "),
                changed(args, "food_name", "x".repeat(121)), changed(args, "logged_date", LocalDate.now().plusDays(1).toString()),
                changed(args, "logged_date", "2026-02-30"), changed(args, "nutrition_source", "VERIFIED"), changed(args, "request_id", "not-a-uuid")))
            rejected(rpc.request("tools/call", Map.of("name", "add_meal_entry", "arguments", bad)));
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).isEmpty();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM mcp_write_receipts WHERE user_id=?", Integer.class, owner.getId().toString())).isZero();
    }

    @Test void concurrentRetriesCommitOneMealAndAccountDeletionRemovesReceipts() throws Exception {
        var args = mealArguments();
        var pool = Executors.newFixedThreadPool(2);
        try {
            var responses = pool.invokeAll(List.<java.util.concurrent.Callable<Map<String, Object>>>of(
                    () -> writes.execute(owner.getId(), "add_meal_entry", new McpInput(args)),
                    () -> writes.execute(owner.getId(), "add_meal_entry", new McpInput(args))));
            assertThat(responses.get(0).get().get("entry_id").toString()).isEqualTo(responses.get(1).get().get("entry_id").toString());
        } finally { pool.shutdownNow(); }
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).hasSize(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM mcp_write_receipts WHERE user_id=?", Integer.class, owner.getId().toString())).isEqualTo(1);
        accounts.delete(owner.getId(), "DELETE");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM mcp_write_receipts WHERE user_id=?", Integer.class, owner.getId().toString())).isZero();
    }

    @Test void revokedOrExpiredTokensCannotReplayACommittedWrite() throws Exception {
        var tokens = tokens(owner); var rpc = new FitnessRpc(tokens); var args = mealArguments();
        rpc.data("add_meal_entry", args);
        String access = tokens.path("access_token").asText();
        var grant = authorizations.findByToken(access, OAuth2TokenType.ACCESS_TOKEN);
        var expired = new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, access,
                Instant.now().minusSeconds(600), Instant.now().minusSeconds(10), Set.copyOf(OAuthSettings.SCOPES));
        authorizations.save(OAuth2Authorization.from(grant).token(expired, metadata -> metadata.putAll(grant.getAccessToken().getMetadata())).build());
        String body = mapper.writeValueAsString(Map.of("jsonrpc", "2.0", "id", 99, "method", "tools/call", "params", Map.of("name", "add_meal_entry", "arguments", args)));
        assertThat(send(HttpClient.newHttpClient(), tokens, null, body).statusCode()).isEqualTo(401);
        authorizations.save(grant); grants.disconnect(owner.getId());
        assertThat(send(HttpClient.newHttpClient(), tokens, null, body).statusCode()).isEqualTo(401);
        assertThat(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(owner.getId(), LocalDate.now())).hasSize(1);
    }

    @Test void rotatingRefreshPreservesApprovedWritePermissionsAndCanNarrowToWriteOnly() throws Exception {
        var original = tokens(owner);
        var narrowed = json(mvc.perform(post("/oauth2/token").with(httpBasic(CLIENT, SECRET)).param("grant_type", "refresh_token")
                .param("refresh_token", original.path("refresh_token").asText()).param("resource", RESOURCE)
                .param("scope", "workouts:write")).andExpect(status().isOk()).andReturn());
        assertThat(grants.introspect(narrowed.path("access_token").asText()).getAuthorities())
                .extracting(a -> a.getAuthority()).containsExactly("SCOPE_workouts:write");
        var rpc = new FitnessRpc(narrowed);
        rpc.data("create_exercise", Map.of("request_id", UUID.randomUUID().toString(), "name", "Refreshed exercise " + UUID.randomUUID(),
                "muscle_group", "BACK", "equipment", "CABLE", "difficulty", "BEGINNER"));
        rejected(rpc.request("tools/call", Map.of("name", "get_training_plan", "arguments", Map.of())));
    }
    private JsonNode json(MvcResult result) throws Exception { return mapper.readTree(result.getResponse().getContentAsString()); }
    private String query(String url, String key) {
        String value = UriComponentsBuilder.fromUriString(url).build().getQueryParams().getFirst(key);
        return value == null ? null : java.net.URLDecoder.decode(value, StandardCharsets.UTF_8);
    }
}
