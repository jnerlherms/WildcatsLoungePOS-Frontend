package com.citucss.POS.config;

import com.citucss.POS.service.RateLimitService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final String BODY =
        "{\"message\":\"Too many requests. Please wait and try again.\"}";

    private static final List<Rule> RULES = List.of(
        new Rule("POST", "^/api/orders$", 12, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/counter-sale$", 30, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/\\d+/pay-online$", 10, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/\\d+/pay-cash$", 30, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/\\d+/void$", 10, Duration.ofMinutes(1)),
        new Rule("GET", "^/api/qr/verify$", 30, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/qr/regenerate$", 5, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/shifts/attendance/clock-(in|out)$", 10, Duration.ofMinutes(1))
    );

    private final RateLimitService rateLimitService;

    public RateLimitFilter(RateLimitService rateLimitService) {
        this.rateLimitService = rateLimitService;
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getServletPath();
        String method = request.getMethod();
        for (Rule rule : RULES) {
            if (!rule.matches(method, path)) {
                continue;
            }
            long retryAfter = rateLimitService.consume(
                rule.key() + ":" + clientIp(request),
                rule.limit,
                rule.window
            );
            if (retryAfter > 0) {
                reject(request, response, retryAfter);
                return;
            }
            break;
        }

        filterChain.doFilter(request, response);
    }

    private void reject(
        HttpServletRequest request,
        HttpServletResponse response,
        long retryAfter
    ) throws IOException {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            response.setHeader("Access-Control-Allow-Origin", origin);
            response.setHeader("Vary", "Origin");
        }
        response.setStatus(429);
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfter));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(BODY);
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private static final class Rule {
        private final String method;
        private final Pattern pathPattern;
        private final int limit;
        private final Duration window;

        private Rule(String method, String pathRegex, int limit, Duration window) {
            this.method = method;
            this.pathPattern = Pattern.compile(pathRegex);
            this.limit = limit;
            this.window = window;
        }

        private boolean matches(String requestMethod, String path) {
            return method.equalsIgnoreCase(requestMethod) && pathPattern.matcher(path).matches();
        }

        private String key() {
            return method + ":" + pathPattern.pattern();
        }
    }
}
