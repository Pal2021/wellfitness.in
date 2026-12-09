package com.wellfitness.features.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.auth.*;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.features.diet.MealEntryRepository;
import com.wellfitness.features.workout.WorkoutSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import java.util.*;
import static com.wellfitness.features.planning.PlanModels.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="app.ai.features.enabled=false") @AutoConfigureMockMvc @ActiveProfiles("test")
class PlanningApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired UserRepository users;
    @Autowired MealEntryRepository meals;
    @Autowired WorkoutSessionRepository sessions;
    @MockBean EmailService emails;
    @MockBean EmailOtpService otps;
    @MockBean GoogleTokenVerifierService google;
    private User user;
    private RequestPostProcessor owner() { return authentication(new UsernamePasswordAuthenticationToken(user,null,List.of())); }
    @BeforeEach void setup() { user=users.saveAndFlush(User.builder().name("API planning fixture").email(UUID.randomUUID()+"@example.test").build()); }

    @Test void completeFlowWithAllAiDisabledSetsWorkoutAndNutritionAndPreservesHistoricalCounts() throws Exception {
        mvc.perform(get("/api/features")).andExpect(status().isOk()).andExpect(jsonPath("$.data.enabled").value(false));
        var input=PlanningRulesTest.input();
        long mealCount=meals.count(), sessionCount=sessions.count();
        var response=mvc.perform(post("/api/planning/preview").with(owner()).contentType("application/json").content(mapper.writeValueAsString(input)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.nutrition.calories").value(1820)).andReturn().getResponse().getContentAsString();
        var preview=mapper.treeToValue(mapper.readTree(response).path("data"),Preview.class);
        mvc.perform(get("/api/planning/current").with(owner())).andExpect(jsonPath("$.data.activationId").doesNotExist());
        var body=mapper.createObjectNode(); body.put("activationId",UUID.randomUUID().toString()); body.put("approved",true);
        body.set("preferences",mapper.valueToTree(input)); body.set("nutrition",mapper.valueToTree(preview.nutrition()));
        body.set("schedule",mapper.valueToTree(preview.training().schedule()));
        String request=body.toString();
        for (int attempt=0; attempt<2; attempt++) mvc.perform(post("/api/planning/activate").with(owner()).contentType("application/json").content(request))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.currentTargets.calories").value(1820));
        mvc.perform(get("/api/diet/day").param("date","2026-12-09").with(owner())).andExpect(jsonPath("$.data.targets.calories").value(1820));
        mvc.perform(get("/api/splits/active").with(owner())).andExpect(status().isOk()).andExpect(jsonPath("$.data.days.length()").value(7));
        assertThat(meals.count()).isEqualTo(mealCount); assertThat(sessions.count()).isEqualTo(sessionCount);
        mvc.perform(post("/api/coach/ask").with(owner()).contentType("application/json").content("{\"message\":\"Hello\"}"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.error").value("AI_DISABLED"));
    }
    @Test void anonymousInvalidAndUnapprovedRequestsCannotActivate() throws Exception {
        mvc.perform(post("/api/planning/preview").contentType("application/json").content("{}")) .andExpect(status().isForbidden());
        mvc.perform(post("/api/planning/preview").with(owner()).contentType("application/json").content("{}")) .andExpect(status().isBadRequest());
        mvc.perform(post("/api/planning/activate").with(owner()).contentType("application/json").content("{}")) .andExpect(status().isBadRequest());
        mvc.perform(get("/api/planning/current").with(owner()).param("userId",UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.activationId").doesNotExist());
    }
    @Test void optionalEnhancementReturnsDeterministicFallbackWhileDisabled() throws Exception {
        mvc.perform(post("/api/planning/enhance").with(owner()).contentType("application/json").content(mapper.writeValueAsString(PlanningRulesTest.input())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.enhanced").value(false));
    }
}
