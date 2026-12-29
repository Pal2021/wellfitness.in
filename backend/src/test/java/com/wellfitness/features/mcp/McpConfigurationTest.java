package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.modelcontextprotocol.server.McpSyncServer;
import io.modelcontextprotocol.server.transport.HttpServletStreamableServerTransportProvider;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

class McpConfigurationTest {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withUserConfiguration(McpConfiguration.LocalServerConfiguration.class)
            .withBean(ObjectMapper.class, ObjectMapper::new);

    @Test
    void endpointIsAbsentByDefault() {
        context.run(ctx -> {
            assertThat(ctx).hasNotFailed();
            assertThat(ctx).doesNotHaveBean(McpSyncServer.class);
            assertThat(ctx).doesNotHaveBean(HttpServletStreamableServerTransportProvider.class);
        });
    }

    @Test
    void enablementRequiresAnExplicitLoopbackBind() {
        for (String address : new String[]{"", "0.0.0.0", "::", "192.0.2.1"}) {
            context.withPropertyValues("app.mcp.enabled=true", "server.address=" + address)
                    .run(ctx -> assertThat(ctx.getStartupFailure())
                            .hasRootCauseMessage("MCP Phase 1 requires server.address=127.0.0.1 or ::1 and a non-production profile"));
        }
    }

    @Test
    void productionProfilesCannotEnableTheProbeEvenOnLoopback() {
        for (String profile : new String[]{"prod", "production"}) {
            context.withInitializer(ctx -> ctx.getEnvironment().setActiveProfiles(profile))
                    .withPropertyValues("app.mcp.enabled=true", "server.address=127.0.0.1")
                    .run(ctx -> assertThat(ctx.getStartupFailure())
                            .hasRootCauseMessage("MCP Phase 1 requires server.address=127.0.0.1 or ::1 and a non-production profile"));
        }
    }
}
