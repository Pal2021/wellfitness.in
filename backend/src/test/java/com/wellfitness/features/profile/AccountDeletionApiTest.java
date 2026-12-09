package com.wellfitness.features.profile;

import com.wellfitness.common.security.JwtUtil;
import com.wellfitness.features.auth.*;
import com.wellfitness.features.auth.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "app.profile.deletion-enabled=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AccountDeletionApiTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired JwtUtil jwt;
    @MockBean EmailService emails;
    @MockBean EmailOtpService otps;
    @MockBean GoogleTokenVerifierService google;

    @Test void anonymousRequestsAreBlocked() throws Exception {
        mvc.perform(get("/api/profile/deletion")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/profile").contentType("application/json").content("{\"confirmation\":\"DELETE\"}"))
                .andExpect(status().isForbidden());
    }

    @Test void deletionRevokesExistingJwtAndCannotTargetAnotherAccount() throws Exception {
        var owner = users.saveAndFlush(User.builder().name("Delete API fixture").email(UUID.randomUUID()+"@example.test").build());
        var other = users.saveAndFlush(User.builder().name("Keep API fixture").email(UUID.randomUUID()+"@example.test").build());
        String token = "Bearer " + jwt.generateToken(owner.getId(), owner.getEmail());
        mvc.perform(get("/api/profile/deletion").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.enabled").value(true));
        mvc.perform(delete("/api/profile").header("Authorization", token).contentType("application/json")
                .content("{\"confirmation\":\"delete\"}"))
                .andExpect(status().isBadRequest());
        assertThat(users.existsById(owner.getId())).isTrue();
        mvc.perform(delete("/api/profile").header("Authorization", token).contentType("application/json")
                .content("{\"confirmation\":\"DELETE\",\"userId\":\""+other.getId()+"\"}"))
                .andExpect(status().isOk());
        assertThat(users.existsById(owner.getId())).isFalse();
        assertThat(users.existsById(other.getId())).isTrue();
        mvc.perform(get("/api/profile").header("Authorization", token)).andExpect(status().isForbidden());
    }
}
