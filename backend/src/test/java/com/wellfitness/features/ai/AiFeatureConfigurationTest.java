package com.wellfitness.features.ai;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;
import static org.assertj.core.api.Assertions.assertThat;

class AiFeatureConfigurationTest {
    @Configuration(proxyBeanMethods=false) @EnableConfigurationProperties(AiFeatures.class)
    static class Config {}
    private final ApplicationContextRunner context=new ApplicationContextRunner().withUserConfiguration(Config.class)
            .withPropertyValues("app.ai.features.enabled=true","app.ai.features.plan-enhancement-enabled=true",
                    "AZURE_OPENAI_ENDPOINT=https://fixture.openai.azure.com","AZURE_OPENAI_API_KEY=fixture-key",
                    "AZURE_OPENAI_DEPLOYMENT_NAME=fixture-alias");
    @Test void applicationDefaultsEnableEveryConfiguredAiToolAndHonorExplicitOptOut() throws java.io.IOException {
        var properties=org.springframework.core.io.support.PropertiesLoaderUtils.loadAllProperties("application.properties");
        var defaults=properties.stringPropertyNames().stream()
                .filter(name -> name.startsWith("app.ai.features."))
                .map(name -> name+"="+properties.getProperty(name)).toArray(String[]::new);
        var configured=context.withPropertyValues(defaults);
        configured.run(ctx -> assertThat(ctx.getBean(AiFeatures.class).availability())
                .isEqualTo(new AiFeatures.Availability(true,true,true,true,true)));
        configured.withPropertyValues("AI_MEAL_SUGGESTIONS_ENABLED=false").run(ctx -> {
            var availability=ctx.getBean(AiFeatures.class).availability();
            assertThat(availability.mealSuggestions()).isFalse();
            assertThat(availability.planEnhancement()).isTrue();
            assertThat(availability.coach()).isTrue();
            assertThat(availability.nutritionEstimation()).isTrue();
        });
        configured.withPropertyValues("AZURE_OPENAI_API_KEY=").run(ctx ->
                assertThat(ctx.getBean(AiFeatures.class).availability())
                        .isEqualTo(new AiFeatures.Availability(true,false,false,false,false)));
    }
    @Test void deploymentAliasAndExistingFlagsBindWithoutExposingCredentials() {
        context.run(ctx -> {
            var features=ctx.getBean(AiFeatures.class);
            assertThat(features.getDeployment()).isEqualTo("fixture-alias");
            assertThat(features.availability().planEnhancement()).isTrue();
            assertThat(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(features.availability()))
                    .doesNotContain("fixture-key","fixture-alias","openai.azure.com");
        });
        context.withPropertyValues("app.ai.features.enabled=false").run(ctx -> assertThat(ctx.getBean(AiFeatures.class).availability().planEnhancement()).isFalse());
        context.withPropertyValues("AZURE_OPENAI_API_KEY=").run(ctx -> assertThat(ctx.getBean(AiFeatures.class).availability().planEnhancement()).isFalse());
        context.withPropertyValues("AZURE_OPENAI_DEPLOYMENT=canonical-name").run(ctx -> assertThat(ctx.getBean(AiFeatures.class).getDeployment()).isEqualTo("canonical-name"));
    }
}
