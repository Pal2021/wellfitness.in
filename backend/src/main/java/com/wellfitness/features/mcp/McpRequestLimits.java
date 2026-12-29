package com.wellfitness.features.mcp;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.OAuth2AuthenticatedPrincipal;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.time.Clock;
import java.util.HashMap;
import java.util.concurrent.Semaphore;

/** In-process MCP-only budgets. These never read or write the app's AI quota. */
final class McpRequestLimits {
    private final int accountLimit;
    private final int globalLimit;
    private final Clock clock;
    private final HashMap<String, Integer> accounts = new HashMap<>();
    private long minute = -1;
    private int global;
    private final Semaphore executions;

    McpRequestLimits(int accountLimit, int globalLimit, int concurrency, Clock clock) {
        if (accountLimit < 1 || accountLimit > 600 || globalLimit < accountLimit || globalLimit > 6000
                || concurrency < 1 || concurrency > 32) throw new IllegalArgumentException("Invalid MCP request limits");
        this.accountLimit = accountLimit; this.globalLimit = globalLimit; this.clock = clock;
        executions = new Semaphore(concurrency);
    }
    synchronized boolean allow(String subject) {
        long current = clock.instant().getEpochSecond() / 60;
        if (current != minute) { minute = current; global = 0; accounts.clear(); }
        if (subject == null) { if (global >= globalLimit) return false; global++; return true; }
        if (!accounts.containsKey(subject) && accounts.size() >= 4096) return false;
        int count = accounts.compute(subject, (key, previous) -> previous == null ? 1 : Math.min(previous + 1, accountLimit + 1));
        return count <= accountLimit;
    }
    boolean enterTool() { return executions.tryAcquire(); }
    void leaveTool() { executions.release(); }
    OncePerRequestFilter globalFilter() { return new GlobalFilter(); }
    OncePerRequestFilter accountFilter() { return new AccountFilter(); }
    private void reject(HttpServletResponse response) throws IOException {
        response.setStatus(429); response.setHeader("Retry-After", "60");
        response.setHeader("Cache-Control", "no-store"); response.setContentType("application/json");
        response.getWriter().write("{\"error\":\"mcp_rate_limited\"}");
    }
    private final class GlobalFilter extends OncePerRequestFilter {
        @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws IOException, ServletException {
            if (!allow(null)) { reject(response); return; }
            chain.doFilter(request, response);
        }
    }
    private final class AccountFilter extends OncePerRequestFilter {
        @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws IOException, ServletException {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof OAuth2AuthenticatedPrincipal principal
                    && !allow(principal.getName())) { reject(response); return; }
            chain.doFilter(request, response);
        }
    }
}
