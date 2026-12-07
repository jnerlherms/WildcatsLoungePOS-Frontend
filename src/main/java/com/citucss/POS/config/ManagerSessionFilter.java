package com.citucss.POS.config;

import com.citucss.POS.dto.StaffUserResponse;
import com.citucss.POS.service.ManagerSessionService;
import com.citucss.POS.service.StaffSessionService;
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
    private static final String EXPIRED_BODY = "{\"message\":\"Session expired. Please log in again.\"}";

    private final ManagerSessionService managerSessionService;
    private final StaffSessionService staffSessionService;

    public ManagerSessionFilter(
        ManagerSessionService managerSessionService,
        StaffSessionService staffSessionService
    ) {
        this.managerSessionService = managerSessionService;
        this.staffSessionService = staffSessionService;
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        String method = request.getMethod();
        String path = request.getServletPath();

        if ("OPTIONS".equalsIgnoreCase(method)) {
            filterChain.doFilter(request, response);
            return;
        }

        String auth = request.getHeader(ManagerSessionService.TOKEN_HEADER);
        boolean hasBearer = auth != null && auth.startsWith("Bearer ") && !auth.substring(7).trim().isEmpty();

        // Admin-only endpoints require a valid staff session with ADMIN role.
        if (isAdminProtected(path)) {
            StaffUserResponse user;
            try {
                user = staffSessionService.validateUser(auth);
            } catch (Exception ex) {
                reject(request, response);
                return;
            }
            if (!hasRole(user.getRole(), "ADMIN")) {
                rejectForbidden(request, response);
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        // Manager-only protected endpoints require a valid manager session.
        if (isManagerProtected(path, method)) {
            try {
                managerSessionService.validateUser(auth);
                filterChain.doFilter(request, response);
                return;
            } catch (Exception ex) {
                reject(request, response);
                return;
            }
        }

        // For other API requests, if a token is present it must be valid
        // (manager or staff). This enforces single-device staff login kickout.
        if (hasBearer && !isPublicAuthEndpoint(path)) {
            boolean valid = isValidManager(auth) || isValidStaff(auth);
            if (!valid) {
                reject(request, response);
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isValidManager(String auth) {
        try {
            managerSessionService.validateUser(auth);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isValidStaff(String auth) {
        try {
            staffSessionService.validateUser(auth);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void reject(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            response.setHeader("Access-Control-Allow-Origin", origin);
            response.setHeader("Vary", "Origin");
        }
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(EXPIRED_BODY);
    }

    private void rejectForbidden(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            response.setHeader("Access-Control-Allow-Origin", origin);
            response.setHeader("Vary", "Origin");
        }
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"message\":\"Admin access required.\"}");
    }

    private boolean isAdminProtected(String path) {
        if (path.equals("/api/staff-users")) {
            return true;
        }
        if (!path.startsWith("/api/staff-users/")) {
            return false;
        }
        return !isPublicAuthEndpoint(path)
            && !path.equals("/api/staff-users/staff-logout")
            && !path.equals("/api/staff-users/logout");
    }

    private boolean hasRole(String roles, String targetRole) {
        if (roles == null || roles.isBlank()) {
            return false;
        }
        for (String part : roles.split(",")) {
            if (targetRole.equalsIgnoreCase(part.trim())) {
                return true;
            }
        }
        return false;
    }

    private boolean isPublicAuthEndpoint(String path) {
        return path.equals("/api/staff-users/login")
            || path.equals("/api/staff-users/manager-login")
            || path.equals("/api/staff-users/staff-session")
            || path.equals("/api/staff-users/session");
    }

    private boolean isManagerProtected(String path, String method) {
        if ("GET".equalsIgnoreCase(method) || "HEAD".equalsIgnoreCase(method)) {
            // GET reads are not manager-protected (public reads / staff UI)
            if (path.equals("/api/staff-users/session")) return true;
            return false;
        }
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