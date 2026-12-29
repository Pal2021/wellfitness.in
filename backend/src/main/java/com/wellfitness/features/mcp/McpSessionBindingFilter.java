package com.wellfitness.features.mcp;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.OAuth2AuthenticatedPrincipal;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

/** SDK session IDs are bound to a validated subject and grant, never treated as bearer credentials. */
final class McpSessionBindingFilter extends OncePerRequestFilter {
    private record Owner(String subject, String grant, Instant created) {}
    private final ConcurrentHashMap<String, Owner> owners = new ConcurrentHashMap<>();

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof OAuth2AuthenticatedPrincipal principal)) {
            chain.doFilter(request, response); return;
        }
        owners.entrySet().removeIf(e -> e.getValue().created().isBefore(Instant.now().minusSeconds(86400)));
        String session = request.getHeader("Mcp-Session-Id");
        String grant = principal.getAttribute("grant_id");
        if (session != null) {
            var owner = owners.get(session);
            if (owner == null || !owner.subject().equals(principal.getName()) || !owner.grant().equals(grant)) {
                response.sendError(404); return;
            }
        } else if (owners.size() >= 10000) { response.sendError(503); return; }
        chain.doFilter(request, new HttpServletResponseWrapper(response) {
            @Override public void setHeader(String name, String value) {
                if ("Mcp-Session-Id".equalsIgnoreCase(name) && value != null)
                    owners.putIfAbsent(value, new Owner(principal.getName(), grant, Instant.now()));
                super.setHeader(name, value);
            }
        });
        if (session != null && "DELETE".equals(request.getMethod()) && response.getStatus() < 300) owners.remove(session);
    }
}
