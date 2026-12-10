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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

    private static final String BODY =
        "{\"message\":\"Too many requests. Please wait and try again.\"}";

    private static final List<Rule> RULES = List.of(
        new Rule("POST", "^/api/orders$", 5, Duration.ofMinutes(10), "X-Menu-Session"),
        new Rule("POST", "^/api/orders/counter-sale$", 30, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/\\d+/pay-online$", 10, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/\\d+/pay-cash$", 30, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/orders/\\d+/void$", 10, Duration.ofMinutes(1)),
        new Rule("POST", "^/api/menu-session$", 60, Duration.ofMinutes(1)),
        new Rule("GET", "^/api/menu-session$", 120, Duration.ofMinutes(1)),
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
                rule.key(clientIp(request), request),
                rule.limit,
                rule.window
            );
            if (retryAfter > 0) {
                log.warn(
                    "Rate limit hit for {} {} from {} (retry after {}s)",
                    method,
                    path,
                    clientIp(request),
                    retryAfter
                );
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
        private final String scopeHeader;

        private Rule(String method, String pathRegex, int limit, Duration window) {
            this(method, pathRegex, limit, window, null);
        }

        private Rule(
            String method,
            String pathRegex,
            int limit,
            Duration window,
            String scopeHeader
        ) {
            this.method = method;
            this.pathPattern = Pattern.compile(pathRegex);
            this.limit = limit;
            this.window = window;
            this.scopeHeader = scopeHeader;
        }

        private boolean matches(String requestMethod, String path) {
            return method.equalsIgnoreCase(requestMethod) && pathPattern.matcher(path).matches();
        }

        private String key(String clientIp, HttpServletRequest request) {
            StringBuilder key = new StringBuilder(method)
                .append(':')
                .append(pathPattern.pattern())
                .append(':')
                .append(clientIp);
            if (scopeHeader != null) {
                String scope = request.getHeader(scopeHeader);
                if (scope != null && !scope.isBlank()) {
                    key.append(':').append(scope.trim());
                }
            }
            return key.toString();
        }
    }
}
