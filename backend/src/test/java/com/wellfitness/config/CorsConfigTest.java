package com.wellfitness.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.cors.CorsConfiguration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class CorsConfigTest {

    @Test
    void usesConfiguredProductionOrigins() {
        CorsConfig config = new CorsConfig();
        ReflectionTestUtils.setField(config, "allowedOrigins",
                " https://wellfitness.in, https://www.wellfitness.in, https://wellfitness-ten.vercel.app ");

        CorsConfiguration cors = config.corsConfigurationSource()
                .getCorsConfiguration(new MockHttpServletRequest("GET", "/api/features"));

        assertEquals("https://wellfitness.in", cors.checkOrigin("https://wellfitness.in"));
        assertEquals("https://www.wellfitness.in", cors.checkOrigin("https://www.wellfitness.in"));
        assertNull(cors.checkOrigin("https://unrelated.example"));
    }
}
