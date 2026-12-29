package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.auth.EmailOtpService;
import com.wellfitness.features.auth.EmailService;
import com.wellfitness.features.auth.GoogleTokenVerifierService;
import com.wellfitness.features.auth.UserRepository;
import com.wellfitness.features.auth.entity.User;
import com.wellfitness.common.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.mcp.enabled=true", "server.address=127.0.0.1"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class McpTransportIntegrationTest {
    @LocalServerPort int port;
    @Autowired ObjectMapper mapper;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired JwtUtil jwt;
    @MockBean EmailService emails;
    @MockBean EmailOtpService otps;
    @MockBean GoogleTokenVerifierService google;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Test
    void initializesDiscoversAndExecutesOnlyTheNonSensitiveToolOverRealHttp() throws Exception {
        var init = send(null, message(1, "initialize", Map.of("protocolVersion", "2025-11-25",
                "capabilities", Map.of(), "clientInfo", Map.of("name", "phase1-test", "version", "1.0"))));
        assertThat(init.statusCode()).isEqualTo(200);
        var initialized = json(init);
        assertThat(initialized.at("/result/serverInfo/name").asText()).isEqualTo("WellFitness");
        assertThat(initialized.at("/result/protocolVersion").asText()).isEqualTo("2025-11-25");
        String session = init.headers().firstValue("Mcp-Session-Id").orElseThrow();
        try {
            assertThat(send(session, mapper.writeValueAsString(Map.of("jsonrpc", "2.0", "method", "notifications/initialized")))
                    .statusCode()).isEqualTo(202);
            var discovered = send(session, message(2, "tools/list", Map.of()));
            assertThat(discovered.statusCode()).isEqualTo(200);
            var tools = json(discovered).at("/result/tools");
            assertThat(tools.size()).isEqualTo(1);
            assertThat(tools.get(0).path("name").asText()).isEqualTo("wellfitness_connection_test");
            assertThat(tools.get(0).at("/annotations/readOnlyHint").asBoolean()).isTrue();
            assertThat(tools.get(0).at("/annotations/openWorldHint").asBoolean()).isFalse();

            var executed = send(session, message(3, "tools/call", Map.of("name", "wellfitness_connection_test", "arguments", Map.of())));
            assertThat(executed.statusCode()).isEqualTo(200);
            var result = json(executed).path("result");
            assertThat(result.path("isError").asBoolean()).isFalse();
            assertThat(result.at("/content/0/text").asText()).isEqualTo("WellFitness MCP connection OK.");
            assertThat(result.path("structuredContent")).isEqualTo(mapper.valueToTree(Map.of("server", "WellFitness", "status", "ok")));

            var rejected = json(send(session, message(4, "tools/call", Map.of("name", "wellfitness_connection_test",
                    "arguments", Map.of("unexpected", "value")))));
            assertThat(rejected.has("error") || rejected.at("/result/isError").asBoolean()).isTrue();
        } finally {
            var closed = client.send(request().header("Mcp-Session-Id", session).DELETE().build(), HttpResponse.BodyHandlers.ofString());
            assertThat(closed.statusCode()).isEqualTo(200);
        }
    }

    @Test
    void rejectsUntrustedOriginsAndNonLoopbackClients() throws Exception {
        var response = client.send(request().header("Origin", "https://untrusted.example")
                .POST(HttpRequest.BodyPublishers.ofString("{}")).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(403);
        mvc.perform(post("/mcp").with(request -> { request.setRemoteAddr("192.0.2.10"); return request; })
                .header("X-Forwarded-For", "127.0.0.1").contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsDnsRebindingHostHeaders() throws Exception {
        try (var socket = new Socket("127.0.0.1", port)) {
            socket.setSoTimeout(5000);
            var wire = "POST /mcp HTTP/1.1\r\nHost: untrusted.example\r\nAccept: application/json, text/event-stream\r\n"
                    + "Content-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}";
            socket.getOutputStream().write(wire.getBytes(StandardCharsets.US_ASCII));
            socket.getOutputStream().flush();
            var statusLine = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.US_ASCII)).readLine();
            assertThat(statusLine).contains("421");
        }
    }

    @Test
    void enablingMcpDoesNotMakeRestEndpointsPublic() throws Exception {
        var anonymous = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/profile"))
                .GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(anonymous.statusCode()).isEqualTo(403);
        var user = users.saveAndFlush(User.builder().name("MCP REST fixture")
                .email(UUID.randomUUID() + "@example.test").build());
        try {
            var authenticated = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/profile"))
                    .header("Authorization", "Bearer " + jwt.generateToken(user.getId(), user.getEmail()))
                    .GET().build(), HttpResponse.BodyHandlers.ofString());
            assertThat(authenticated.statusCode()).isEqualTo(200);
            assertThat(mapper.readTree(authenticated.body()).at("/data/id").asText()).isEqualTo(user.getId().toString());
        } finally {
            users.deleteById(user.getId());
        }
    }

    private HttpRequest.Builder request() {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/mcp"))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json, text/event-stream")
                .header("MCP-Protocol-Version", "2025-11-25");
    }

    private HttpResponse<String> send(String session, String body) throws Exception {
        var builder = request();
        if (session != null) builder.header("Mcp-Session-Id", session);
        return client.send(builder.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private String message(int id, String method, Map<String, Object> params) throws Exception {
        return mapper.writeValueAsString(Map.of("jsonrpc", "2.0", "id", id, "method", method, "params", params));
    }

    private JsonNode json(HttpResponse<String> response) throws Exception {
        String body = response.body();
        if (response.headers().firstValue("Content-Type").orElse("").startsWith("text/event-stream")) {
            body = body.lines().filter(line -> line.startsWith("data:")).map(line -> line.substring(5).trim()).findFirst().orElseThrow();
        }
        return mapper.readTree(body);
    }
}
