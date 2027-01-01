package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.modelcontextprotocol.server.McpServer;
import io.modelcontextprotocol.server.McpSyncServerExchange;
import io.modelcontextprotocol.spec.McpSchema;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.oauth2.server.resource.introspection.BadOpaqueTokenException;
import org.springframework.stereotype.Component;
import java.util.*;

@Component @RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
class McpFitnessTools {
    private final OAuthGrantService grants;
    private final OAuthSettings settings;
    private final McpFitnessReadService reads;
    private final McpFitnessWriteService writes;
    private final McpRequestLimits limits;
    private final ObjectMapper mapper;
    private record Definition(String name, String description, List<String> scopes,
                              Map<String, Object> properties, List<String> required) {}

    McpSchema.CallToolResult connection(McpSyncServerExchange exchange, Map<String, Object> arguments) {
        return execute(new Definition("wellfitness_connection_test", "Connectivity", List.of("profile:read"), Map.of(), List.of()), exchange, arguments);
    }

    void register(McpServer.SyncSpecification<?> server) {
        for (var definition : definitions()) {
            boolean write = definition.scopes().stream().anyMatch(scope -> scope.endsWith(":write"));
            var tool = McpSchema.Tool.builder(definition.name())
                    .description(definition.description())
                    .inputSchema(Map.of("type", "object", "properties", definition.properties(),
                            "required", definition.required(), "additionalProperties", false))
                    .outputSchema(Map.of("type", "object"))
                    .annotations(McpSchema.ToolAnnotations.builder().readOnlyHint(!write)
                            .destructiveHint(write && definition.name().startsWith("update_"))
                            .idempotentHint(true).openWorldHint(write && definition.name().contains("meal_entry")).build())
                    .meta(Map.of("securitySchemes", List.of(Map.of("type", "oauth2", "scopes", definition.scopes()))))
                    .build();
            server.toolCall(tool, (exchange, request) -> execute(definition, exchange, request.arguments()));
        }
    }

    private McpSchema.CallToolResult execute(Definition definition, McpSyncServerExchange exchange, Map<String, Object> arguments) {
        Object token = exchange.transportContext().get("accessToken");
        if (!(token instanceof String access)) return authError("invalid_token", definition.scopes());
        // Revalidate here as well as at HTTP ingress: no stale subject/scopes and no reliance on thread-local async state.
        final org.springframework.security.oauth2.core.OAuth2AuthenticatedPrincipal principal;
        try { principal = grants.introspect(access); }
        catch (BadOpaqueTokenException e) { return authError("invalid_token", definition.scopes()); }
        catch (Exception e) { return error("authorization_unavailable", "Authorization could not be checked. Retry shortly."); }
        var authorities = principal.getAuthorities().stream().map(a -> a.getAuthority()).toList();
        if (!definition.scopes().stream().allMatch(scope -> authorities.contains("SCOPE_" + scope)))
            return authError("insufficient_scope", definition.scopes());
        if (!limits.enterTool()) return error("mcp_busy", "Retry shortly; MCP execution capacity is full.");
        try {
            UUID user = UUID.fromString(principal.getName());
            var input = new McpInput(arguments);
            if (!definition.properties().keySet().containsAll(input.values().keySet()))
                throw new IllegalArgumentException("Unknown argument");
            Map<String, Object> data = switch (definition.name()) {
                case "wellfitness_connection_test" -> Map.of("server", "WellFitness", "status", "ok");
                case "get_fitness_profile" -> reads.profile(user);
                case "get_training_plan" -> reads.plan(user, input);
                case "get_workout_history" -> reads.workouts(user, input);
                case "get_exercise_performance" -> reads.performance(user, input);
                case "get_personal_records" -> reads.personalRecords(user, input);
                case "get_progressive_overload" -> reads.progression(user, input);
                case "get_diet_history" -> reads.diet(user, input);
                case "get_body_weight_history" -> reads.bodyWeight(user, input);
                case "get_fitness_summary" -> reads.summary(user, input);
                case "get_workout_logging_context" -> writes.context(user, input);
                case "add_meal_entry", "update_meal_entry", "update_nutrition_targets", "create_exercise",
                        "update_exercise", "log_workout_set", "update_workout_set" -> writes.execute(user, definition.name(), input);
                default -> throw new IllegalArgumentException("Unknown tool");
            };
            if (mapper.writeValueAsBytes(data).length > 32768)
                return error("response_too_large", "Reduce limit or narrow the date range.");
            // Brief text avoids repeating the entire structured dataset in the model's context.
            // Normalize dates, UUIDs and decimals before the SDK's independent output-schema validator.
            return McpSchema.CallToolResult.builder().isError(false).structuredContent(mapper.valueToTree(data))
                    .addTextContent(definition.name().equals("wellfitness_connection_test") ? "WellFitness MCP connection OK."
                            : "WellFitness structured data. Missing values are null; weights are kg.").build();
        } catch (IllegalArgumentException e) {
            return error("invalid_arguments", e.getMessage());
        } catch (com.wellfitness.common.exception.ResourceNotFoundException e) {
            return error("not_found", "Record not found in your account.");
        } catch (com.wellfitness.common.exception.BadRequestException e) {
            return error("invalid_arguments", e.getMessage());
        } catch (Exception e) {
            // Never surface database messages, token values, account IDs or stack traces to the client.
            return error("data_unavailable", "Operation unavailable. For a write retry, reuse the same request_id.");
        } finally { limits.leaveTool(); }
    }

    private McpSchema.CallToolResult authError(String code, List<String> scopes) {
        String challenge = "Bearer resource_metadata=\"" + settings.issuer()
                + "/.well-known/oauth-protected-resource\", error=\"" + code + "\", scope=\"" + String.join(" ", scopes) + "\"";
        return McpSchema.CallToolResult.builder().isError(true).structuredContent(Map.of("error", code))
                .addTextContent("Reconnect WellFitness with the required permissions. Write access requires new consent.")
                .meta(Map.of("mcp/www_authenticate", List.of(challenge))).build();
    }
    private static McpSchema.CallToolResult error(String code, String message) {
        return McpSchema.CallToolResult.builder().isError(true).structuredContent(Map.of("error", code, "message", message))
                .addTextContent(message).build();
    }

    private static List<Definition> definitions() {
        var page = Map.<String, Object>of("page", integer(0, 399), "limit", integer(1, 25));
        var range = Map.<String, Object>of("start_date", Map.of("type", "string", "format", "date"),
                "end_date", Map.of("type", "string", "format", "date"));
        var exercise = Map.<String, Object>of("exercise_id", Map.of("type", "string", "format", "uuid"));
        var undated = Map.<String, Object>of("include_undated", Map.of("type", "boolean"));
        String paging = " Zero-based page (default 0), limit 1-25 (default 10).";
        String dates = " Inclusive YYYY-MM-DD dates in your saved account time zone (UTC if unset), at most 366 days; default last 30 local days.";
        var definitions = new ArrayList<>(List.of(
                new Definition("get_fitness_profile", "Read goals, training experience, height and unit preferences. No contact details or body weight.",
                        List.of("profile:read"), Map.of(), List.of()),
                new Definition("get_training_plan", "Read the active saved split, real day labels, exercises, prescribed sets/reps; paginated schedule rows." + paging,
                        List.of("workouts:read"), page, List.of()),
                new Definition("get_workout_history", "Read completed session headers; supply session_id to page that session's completed sets. Imports never become sessions." + dates + paging,
                        List.of("workouts:read"), combine(range, page, Map.of("session_id", Map.of("type", "string", "format", "uuid"))), List.of()),
                new Definition("get_exercise_performance", "Read completed sets and compatible imported performances for an exercise. Imports are independently paged by historical_page; include_undated defaults true. Never infer dates or combine load conventions." + dates + paging,
                        List.of("workouts:read"), combine(exercise, range, page, undated, Map.of("historical_page", integer(0, 399))), List.of("exercise_id")),
                new Definition("get_personal_records", "Read existing all-time bests merged with historical bests, separated by load convention. Optional dates filter achievement dates, not period bests. Undated imports default included." + paging,
                        List.of("workouts:read"), combine(exercise, range, page, undated), List.of()),
                new Definition("get_progressive_overload", "Read the existing deterministic overload suggestion for a hypothetical set, without logging it. Uses previous completed sets or compatible historical baselines; null means no baseline. All loads are kg.",
                        List.of("workouts:read"), combine(exercise, Map.of("set_number", integer(1, 100), "current_reps", integer(1, 100),
                                "current_weight_kg", Map.of("type", "number", "minimum", 0, "maximum", 1000, "multipleOf", 0.01))),
                        List.of("exercise_id", "set_number", "current_weight_kg", "current_reps")),
                new Definition("get_diet_history", "Read saved meals, calories/macros, range totals and current daily targets. Optional include_nutrients=true includes current nutrient references, recorded-day averages, gaps, top food contributors, provenance and coverage for a range of at most 31 days. Low recorded intake does not diagnose deficiency; sodium is a limit. No food estimation or AI calls; missing values stay null." + dates + paging,
                        List.of("nutrition:read"), combine(range, page, Map.of("include_nutrients",Map.of("type","boolean"))), List.of()),
                new Definition("get_body_weight_history", "Read dated weight entries and actual all-time starting/latest/target weights. Values are explicitly kg, with preferred display unit." + dates + paging,
                        List.of("weight:read"), combine(range, page), List.of()),
                new Definition("get_fitness_summary", "Read compact profile, completed-session/volume totals, nutrition totals/targets and latest weight. Requires all four read scopes." + dates,
                        OAuthSettings.READ_SCOPES, range, List.of())));
        definitions.add(new Definition("get_workout_logging_context", "Find visible exercise IDs by optional search and read your active session and its sets. Start a workout in WellFitness before logging sets. Paginated exercises and active sets." + paging,
                List.of("workouts:read"), combine(page, Map.of("search", Map.of("type", "string", "maxLength", 100))), List.of()));
        for (var write : McpWriteContracts.definitions())
            definitions.add(new Definition(write.name(), write.description(), List.of(write.scope()), write.properties(), write.required()));
        return definitions;
    }
    private static Map<String, Object> integer(int min, int max) { return Map.of("type", "integer", "minimum", min, "maximum", max); }
    @SafeVarargs private static Map<String, Object> combine(Map<String, Object>... values) {
        var combined = new LinkedHashMap<String, Object>();
        for (var value : values) combined.putAll(value);
        return combined;
    }
}
