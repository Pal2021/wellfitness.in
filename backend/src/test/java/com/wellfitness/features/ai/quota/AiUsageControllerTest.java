package com.wellfitness.features.ai.quota;

import com.wellfitness.common.security.JwtAuthFilter;
import com.wellfitness.common.security.JwtUtil;
import com.wellfitness.config.CorsConfig;
import com.wellfitness.config.SecurityConfig;
import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.auth.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AiUsageController.class)
@Import({SecurityConfig.class, CorsConfig.class, JwtAuthFilter.class})
class AiUsageControllerTest {
    @Autowired MockMvc mvc;
    @MockBean AiQuotaService quota;
    @MockBean JwtUtil jwt;
    @MockBean UserRepository users;

    @Test
    void returnsOnlyAuthenticatedUsersAllowanceAndDisablesCaching() throws Exception {
        UUID owner = UUID.randomUUID();
        var principal = new UsernamePasswordAuthenticationToken(User.builder().id(owner).build(), null, List.of());
        when(quota.usage(owner)).thenReturn(new AiUsageController.Usage(10, 3, 7, 25000, 18000,
                Instant.parse("2026-12-09T00:00:00Z"), Instant.parse("2026-12-08T18:00:00Z")));
        mvc.perform(get("/api/ai/usage").param("userId", UUID.randomUUID().toString()).with(authentication(principal)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.remainingActions").value(7))
                .andExpect(jsonPath("$.data.dailyActions").value(10))
                .andExpect(jsonPath("$.data.remainingTokens").value(18000))
                .andExpect(jsonPath("$.data.resetAt").value("2026-12-09T00:00:00Z"))
                .andExpect(jsonPath("$.data.serverNow").value("2026-12-08T18:00:00Z"));
        verify(quota).usage(owner);
        verifyNoMoreInteractions(quota);
    }

    @Test
    void anonymousRequestsCannotReadUsage() throws Exception {
        mvc.perform(get("/api/ai/usage")).andExpect(status().isForbidden());
        verifyNoInteractions(quota);
    }
}
