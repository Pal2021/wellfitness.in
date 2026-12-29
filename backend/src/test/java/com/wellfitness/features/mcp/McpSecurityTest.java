package com.wellfitness.features.mcp;

import com.wellfitness.common.security.JwtAuthFilter;
import com.wellfitness.common.security.JwtUtil;
import com.wellfitness.config.CorsConfig;
import com.wellfitness.config.SecurityConfig;
import com.wellfitness.features.ai.AiFeatures;
import com.wellfitness.features.ai.FeatureController;
import com.wellfitness.features.auth.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = FeatureController.class, properties = "app.mcp.enabled=false")
@Import({McpConfiguration.class, SecurityConfig.class, CorsConfig.class, JwtAuthFilter.class})
class McpSecurityTest {
    @Autowired MockMvc mvc;
    @MockBean JwtUtil jwt;
    @MockBean UserRepository users;
    @MockBean AiFeatures features;

    @Test
    void disabledEndpointRejectsAllTransportMethods() throws Exception {
        mvc.perform(get("/mcp")).andExpect(status().isForbidden());
        mvc.perform(post("/mcp").contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/mcp")).andExpect(status().isForbidden());
        mvc.perform(options("/mcp")).andExpect(status().isForbidden());
        mvc.perform(get("/mcp/anything")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser
    void existingAuthenticationCannotBypassDisabledMcp() throws Exception {
        mvc.perform(post("/mcp").contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void restAuthenticationAndPublicFeatureEndpointKeepTheirExistingRules() throws Exception {
        mvc.perform(get("/api/profile")).andExpect(status().isForbidden());
        mvc.perform(get("/api/features")).andExpect(status().isOk());
    }
}
