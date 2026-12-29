package com.wellfitness.features.mcp;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.assertj.core.api.Assertions.*;

class OAuthSettingsTest {
    private MockEnvironment valid() {
        return new MockEnvironment().withProperty("app.mcp.enabled", "true")
                .withProperty("app.mcp.oauth.issuer", "https://api.wellfitness.test")
                .withProperty("app.mcp.oauth.frontend", "https://wellfitness.test")
                .withProperty("app.mcp.oauth.client-id", "chatgpt")
                .withProperty("app.mcp.oauth.client-secret", "local-test-secret-never-use-in-production")
                .withProperty("app.mcp.oauth.redirect-uris", "https://chatgpt.example/exact-callback");
    }
    @Test void requiresEnabledMcpAndStrongConfiguredCredentials() {
        assertThatThrownBy(() -> OAuthSettings.from(valid().withProperty("app.mcp.enabled", "false"))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> OAuthSettings.from(valid().withProperty("app.mcp.oauth.client-secret", "short"))).isInstanceOf(IllegalStateException.class);
    }
    @Test void rejectsInsecureEndpointsWildcardAndFragmentCallbacks() {
        for (String issuer : new String[]{"http://api.wellfitness.test", "https://api.wellfitness.test/path", "https://api.wellfitness.test/"})
            assertThatThrownBy(() -> OAuthSettings.from(valid().withProperty("app.mcp.oauth.issuer", issuer))).isInstanceOf(IllegalStateException.class);
        for (String callback : new String[]{"http://chatgpt.example/callback", "https://chatgpt.example/*", "https://chatgpt.example/callback#x", ""})
            assertThatThrownBy(() -> OAuthSettings.from(valid().withProperty("app.mcp.oauth.redirect-uris", callback))).isInstanceOf(IllegalStateException.class);
    }
    @Test void localHttpIsDevelopmentOnlyAndResourceUsesFixedIssuer() {
        var env = valid().withProperty("app.mcp.oauth.issuer", "http://127.0.0.1:8080");
        assertThat(OAuthSettings.from(env).resource()).isEqualTo("http://127.0.0.1:8080/mcp");
        env.setActiveProfiles("production");
        assertThatThrownBy(() -> OAuthSettings.from(env)).isInstanceOf(IllegalStateException.class);
    }
    @Test void consentFormActionAllowsOnlyConfiguredCallbackOrigins() {
        var settings = OAuthSettings.from(valid().withProperty("app.mcp.oauth.redirect-uris",
                "https://chatgpt.example/callback,https://chatgpt.example/another?next=ignored,https://other.example:8443/callback"));
        assertThat(settings.consentFormAction()).isEqualTo(
                "form-action 'self' https://chatgpt.example https://other.example:8443");
    }
}
