package com.citucss.POS.config;

import com.citucss.POS.service.ManagerSessionService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class ManagerSessionFilter extends OncePerRequestFilter {
    private static final String EXPIRED_BODY = "{\"message\":\"Manager session expired. Please log in again.\"}";

    private final ManagerSessionService managerSessionService;

    public ManagerSessionFilter(ManagerSessionService managerSessionService) {
        this.managerSessionService = managerSessionService;
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        String method = request.getMethod();
        String path = request.getServletPath();

        if ("OPTIONS".equalsIgnoreCase(method) || isPublicRead(method, path) || !isProtected(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            managerSessionService.validateUser(request.getHeader(ManagerSessionService.TOKEN_HEADER));
            filterChain.doFilter(request, response);
        } catch (Exception ex) {
            String origin = request.getHeader("Origin");
            if ("http://localhost:5173".equals(origin)) {
                response.setHeader("Access-Control-Allow-Origin", origin);
                response.setHeader("Vary", "Origin");
            }
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write(EXPIRED_BODY);
        }
    }

    private boolean isPublicRead(String method, String path) {
        if (!"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method)) {
            return false;
        }
        return path.startsWith("/api/categories")
            || path.startsWith("/api/products")
            || path.startsWith("/api/shifts")
            || path.startsWith("/api/void-tickets");
    }

    private boolean isProtected(String path) {
        if (path.equals("/api/staff-users/session")) {
            return true;
        }
        if (path.startsWith("/api/categories") || path.startsWith("/api/products")) {
            return true;
        }
        if (path.equals("/api/shifts") || path.startsWith("/api/shifts/")) {
            return !path.startsWith("/api/shifts/attendance");
        }
        return path.startsWith("/api/void-tickets/")
            && (path.endsWith("/approve") || path.endsWith("/reject"));
    }
}
