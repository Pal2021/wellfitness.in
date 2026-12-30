package com.wellfitness.features.mcp;

import com.wellfitness.common.security.JwtUtil;
import com.wellfitness.features.auth.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.savedrequest.HttpSessionRequestCache;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.Arrays;

@Controller
@ConditionalOnProperty(prefix = "app.mcp.oauth", name = "enabled", havingValue = "true")
class OAuthLinkController {
    private final OAuthSettings settings;
    private final JwtUtil jwt;
    private final UserRepository users;
    private final OAuth2ClientLookup lookup;
    private final HttpSessionRequestCache cache = new HttpSessionRequestCache();

    OAuthLinkController(OAuthSettings settings, JwtUtil jwt, UserRepository users,
                        org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository clients) {
        this.settings = settings; this.jwt = jwt; this.users = users;
        this.lookup = id -> clients.findByClientId(id) != null && settings.clientId().equals(id);
    }
    private interface OAuth2ClientLookup { boolean valid(String id); }

    @GetMapping("/oauth2/link")
    void link(HttpServletResponse response) throws java.io.IOException {
        response.sendRedirect(settings.frontend() + "/connect/chatgpt");
    }

    @GetMapping("/oauth2/link/context") @ResponseBody
    Map<String, String> context(HttpServletRequest request, HttpServletResponse response, CsrfToken csrf) {
        savedRedirect(request, response);
        response.setHeader("Cache-Control", "no-store");
        return Map.of("csrf", csrf.getToken());
    }

    @PostMapping("/oauth2/link/session") @ResponseBody
    Map<String, String> session(@RequestHeader("Authorization") String bearer, HttpServletRequest request,
                               HttpServletResponse response) {
        String redirect = savedRedirect(request, response);
        if (!bearer.startsWith("Bearer ") || !jwt.validateToken(bearer.substring(7)))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        var user = users.findById(jwt.getUserIdFromToken(bearer.substring(7)))
                .filter(u -> Boolean.TRUE.equals(u.getEmailVerified())).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN));
        request.changeSessionId();
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(user.getId().toString(), null, List.of()));
        SecurityContextHolder.setContext(context);
        new HttpSessionSecurityContextRepository().saveContext(context, request, response);
        cache.removeRequest(request, response);
        response.setHeader("Cache-Control", "no-store");
        return Map.of("redirect", redirect);
    }

    private String savedRedirect(HttpServletRequest request, HttpServletResponse response) {
        var saved = cache.getRequest(request, response);
        if (saved == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Start linking from ChatGPT again");
        URI uri = URI.create(saved.getRedirectUrl());
        if (!"/oauth2/authorize".equals(uri.getPath())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return settings.issuer() + uri.getRawPath() + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery());
    }

    @GetMapping(value = "/oauth2/consent", produces = MediaType.TEXT_HTML_VALUE + ";charset=UTF-8") @ResponseBody
    String consent(@RequestParam("client_id") String client, @RequestParam String state,
                   @RequestParam String scope, Authentication authentication, CsrfToken csrf,
                   HttpServletResponse response) {
        if (!lookup.valid(client)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var user = users.findById(java.util.UUID.fromString(authentication.getName()))
                .filter(u -> Boolean.TRUE.equals(u.getEmailVerified())).orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN));
        response.setHeader("Cache-Control", "no-store");
        // no-referrer makes browser form POSTs send Origin:null, which CORS must reject.
        // Keep the same-origin consent POST identifiable without leaking OAuth URLs externally.
        response.setHeader("Referrer-Policy", "same-origin");
        String nonce = java.util.Base64.getEncoder().encodeToString(
                org.springframework.security.crypto.keygen.KeyGenerators.secureRandom(24).generateKey());
        response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"
                + nonce + "'; " + settings.consentFormAction() + "; frame-ancestors 'none'; base-uri 'none'");
        Set<String> requested = Set.copyOf(Arrays.asList(scope.split(" ")));
        StringBuilder controls = new StringBuilder();
        Map<String, String> labels = Map.of("profile:read", "Fitness profile and goals",
                "workouts:read", "Workouts, plans and personal records", "nutrition:read", "Nutrition and meal history",
                "weight:read", "Body weight and progress", "nutrition:write", "Add and update meals and nutrition goals",
                "workouts:write", "Add and update private exercises and workout sets");
        for (String permission : OAuthSettings.SCOPES) if (requested.contains(permission)) {
            controls.append("<label class=\"permission\"><input type=\"checkbox\" name=\"scope\" value=\"")
                    .append(permission).append(permission.endsWith(":write") ? "\"><span>" : "\" checked><span>").append(labels.get(permission))
                    .append(permission.endsWith(":write") ? "<small>Optional: can change these records</small>" : "<small>Read only</small>")
                    .append("</span></label>");
        }
        return """
                <!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
                <meta name="color-scheme" content="dark light"><title>Connect ChatGPT &middot; WellFitness</title><style>
                :root{color-scheme:dark;--bg:#000;--surface:#1c1c1e;--text:#fff;--muted:#98989d;--line:#38383a;--accent:#a8ff04;--on:#000}
                @media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f2f2f7;--surface:#fff;--text:#000;--muted:#636366;--line:#c6c6c8;--accent:#487800;--on:#fff}}
                *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:17px/1.4 -apple-system,BlinkMacSystemFont,Inter,'Segoe UI',sans-serif}
                main{max-width:480px;margin:6vh auto;padding:24px 16px}header{font-size:15px;font-weight:600;color:var(--accent)}
                h1{font-size:34px;line-height:41px;letter-spacing:-1px;margin:28px 0 12px}p{color:var(--muted);font-size:15px;overflow-wrap:anywhere}
                fieldset{margin:28px 0 20px;padding:0;border:0;border-radius:20px;background:var(--surface);overflow:hidden}
                legend{padding:0 0 12px;font-size:13px;color:var(--muted)}.permission{display:flex;align-items:center;gap:14px;padding:16px;min-height:68px}
                .permission+.permission{border-top:1px solid var(--line)}input{width:22px;height:22px;flex-shrink:0;accent-color:var(--accent)}small{display:block;color:var(--muted);font-size:13px;margin-top:2px}
                button{width:100%%;min-height:50px;border:0;border-radius:9999px;font:inherit;font-weight:600;cursor:pointer;margin-top:12px;background:var(--accent);color:var(--on)}
                button.secondary{background:var(--surface);color:var(--text)}:focus-visible{outline:3px solid var(--accent);outline-offset:4px}
                @media(prefers-reduced-motion:no-preference){button{transition:transform 150ms}button:active{transform:scale(.96)}}
                </style></head><body><main><header>WellFitness</header><h1>Connect ChatGPT</h1>
                <p>Signed in as %s</p><p>Choose what ChatGPT may read. Optional write permissions let it log or correct meals, goals, exercises and sets when you request changes.</p>
                <form method="post" action="/oauth2/authorize"><input type="hidden" name="client_id" value="%s">
                <input type="hidden" name="state" value="%s"><input type="hidden" name="%s" value="%s">
                <fieldset><legend>Choose permissions</legend>%s</fieldset>
                <p>By allowing access, you agree that WellFitness may send your selected fitness, nutrition and body weight data to OpenAI for use in ChatGPT when requested. This information can be sensitive.</p>
                <p>This connection is for general fitness, not medical care. Do not use it to share medical records or protected health information.</p>
                <p>You can disconnect in Profile &rarr; Connected Apps at any time. Disconnecting stops future access; it does not delete information already shared with ChatGPT.</p>
                <button type="submit">Allow selected access</button></form>
                <form method="post" action="/oauth2/authorize"><input type="hidden" name="client_id" value="%s">
                <input type="hidden" name="state" value="%s"><input type="hidden" name="%s" value="%s">
                <button class="secondary" type="submit">Cancel</button></form>
                <p>Read permissions do not allow changes. Write permissions apply only to the selected categories; body weight remains read only.</p></main>
                <script nonce="%s">
                (() => {
                  let submitting = false;
                  document.querySelectorAll('form').forEach(form => form.addEventListener('submit', event => {
                    if (submitting) { event.preventDefault(); return; }
                    submitting = true;
                    document.querySelectorAll('button[type="submit"]').forEach(button => { button.disabled = true; });
                    const button = form.querySelector('button[type="submit"]');
                    if (button) button.textContent = 'Connecting...';
                    form.setAttribute('aria-busy', 'true');
                  }));
                  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
                })();
                </script></body></html>
                """.formatted(escape(user.getEmail()), escape(client), escape(state), escape(csrf.getParameterName()),
                        escape(csrf.getToken()), controls, escape(client), escape(state), escape(csrf.getParameterName()), escape(csrf.getToken()), nonce);
    }

    private static String escape(String text) { return HtmlUtils.htmlEscape(text); }

    @ExceptionHandler(ResponseStatusException.class) @ResponseBody
    org.springframework.http.ResponseEntity<Map<String, String>> linkError(ResponseStatusException error) {
        return org.springframework.http.ResponseEntity.status(error.getStatusCode())
                .header("Cache-Control", "no-store").body(Map.of("error", "Account linking failed. Start again from ChatGPT."));
    }
}
