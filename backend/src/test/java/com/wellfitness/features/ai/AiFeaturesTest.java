package com.wellfitness.features.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.diet.AzureMealIdeaClient;
import com.wellfitness.features.diet.dto.NutritionEstimateRequest;
import com.wellfitness.features.auth.entity.User;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class AiFeaturesTest {
    private AiFeatures configuredFeatures() {
        var features=new AiFeatures();
        features.setEndpoint("https://fixture.openai.azure.com"); features.setDeployment("fixture"); features.setApiKey("fixture-key");
        return features;
    }
    @Test void successfulAiGuidanceUsesTheValidatedPreviewAndCannotReplaceItsTargets() {
        var features=configuredFeatures(); features.setEnabled(true); features.setPlanEnhancementEnabled(true);
        var planning=mock(com.wellfitness.features.planning.PersonalizedPlanService.class);
        var coach=mock(CoachService.class);
        var nutrition=new com.wellfitness.features.diet.dto.NutritionValues(1800,new java.math.BigDecimal("120"),new java.math.BigDecimal("195"),new java.math.BigDecimal("60"));
        var preview=new com.wellfitness.features.planning.PlanModels.Preview("v1",null,"STAY_FIT",nutrition,
                new com.wellfitness.features.planning.PlanModels.Training(null,"Full body",45,java.util.List.of(),java.util.List.of(),java.util.List.of()),
                null,null,java.util.List.of("Validated explanation"),java.util.List.of());
        when(planning.preview(any(),any())).thenReturn(preview);
        when(coach.explainPlan(any(),any())).thenReturn(new CoachController.CoachAnswer("Personalized AI guidance"));
        var input=com.wellfitness.features.planning.PlanModels.Input.builder().weekdays(java.util.List.of("MON")).build();
        var user=User.builder().id(java.util.UUID.randomUUID()).build();
        var result=new PlanEnhancementController(planning,features,coach).explain(user,input);
        assertThat(result.getData().enhanced()).isTrue();
        assertThat(result.getData().explanation()).isEqualTo("Personalized AI guidance");
        assertThat(preview.nutrition()).isEqualTo(nutrition);
        verify(planning).preview(user.getId(),input);
        verify(coach).explainPlan(eq(user),contains("calories=1800"));
        verifyNoMoreInteractions(planning);
    }
    @Test void exhaustedEnhancementCreditsReturnRuleBasedExplanation() {
        var features=configuredFeatures(); features.setEnabled(true); features.setPlanEnhancementEnabled(true);
        var planning=mock(com.wellfitness.features.planning.PersonalizedPlanService.class);
        var coach=mock(CoachService.class);
        var preview=new com.wellfitness.features.planning.PlanModels.Preview("v1",null,"STAY_FIT",null,
                new com.wellfitness.features.planning.PlanModels.Training(null,"Full body",45,java.util.List.of(),java.util.List.of(),java.util.List.of()),
                null,null,java.util.List.of("Rule-based explanation"),java.util.List.of());
        when(planning.preview(any(),any())).thenReturn(preview);
        when(coach.explainPlan(any(),any())).thenThrow(com.wellfitness.features.ai.quota.AiQuotaException.daily(java.time.Instant.now()));
        var result=new PlanEnhancementController(planning,features,coach).explain(User.builder().id(java.util.UUID.randomUUID()).build(),
                com.wellfitness.features.planning.PlanModels.Input.builder().weekdays(java.util.List.of("MON")).build());
        assertThat(result.getData().enhanced()).isFalse();
        assertThat(result.getData().explanation()).isEqualTo("Rule-based explanation");
    }
    @Test void disabledFeaturesNeverReachQuotaDataOrProvider() {
        var features=configuredFeatures(); var data=mock(CoachDataTools.class);
        var quota=mock(com.wellfitness.features.ai.quota.AiQuotaService.class);
        var coach=new CoachService(data,new ObjectMapper(),"","","",quota,features);
        assertThatThrownBy(() -> coach.answer(User.builder().build(),new CoachController.CoachQuestion("Hello",null)))
                .isInstanceOf(AiDisabledException.class);
        var diet=new AzureMealIdeaClient("","","",new ObjectMapper(),quota,features);
        assertThatThrownBy(() -> diet.estimate(java.util.UUID.randomUUID(),new NutritionEstimateRequest("Oats","1 bowl",null)))
                .isInstanceOf(AiDisabledException.class);
        verifyNoInteractions(data,quota);
        assertThat(features.availability().enabled()).isFalse();
        features.setEnabled(true);
        assertThat(features.availability().coach()).isFalse();
        features.setCoachEnabled(true);
        assertThat(features.availability().coach()).isTrue();
        assertThat(features.availability().planEnhancement()).isFalse();
    }
    @Test void providerReadinessAndExistingFlagsBothControlPlanningAvailability() {
        var features=configuredFeatures(); features.setEnabled(true); features.setPlanEnhancementEnabled(true);
        assertThat(features.availability().planEnhancement()).isTrue();
        features.setApiKey(""); assertThat(features.availability().planEnhancement()).isFalse();
        features.setApiKey("YOUR-API-KEY"); assertThat(features.availability().planEnhancement()).isFalse();
        features.setApiKey("fixture-key"); features.setEndpoint("invalid"); assertThat(features.availability().planEnhancement()).isFalse();
        features.setEndpoint("https://fixture.openai.azure.com"); features.setPlanEnhancementEnabled(false);
        assertThat(features.availability().planEnhancement()).isFalse();
        features.setPlanEnhancementEnabled(true); features.setEnabled(false);
        assertThat(features.availability().planEnhancement()).isFalse();
    }
}
