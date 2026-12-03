package com.citucss.POS.service;

import com.citucss.POS.dto.ManagerSessionResponse;
import com.citucss.POS.dto.StaffUserResponse;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ManagerSessionService {
    public static final String TOKEN_HEADER = "Authorization";
    private static final String BEARER_PREFIX = "Bearer ";

    private final Map<String, ManagerSession> sessions = new ConcurrentHashMap<>();

    @Value("${app.manager.session-timeout-minutes:10}")
    private long timeoutMinutes;

    public ManagerSessionResponse create(StaffUserResponse user) {
        cleanupExpired();
        String token = UUID.randomUUID().toString();
        Instant expiresAt = expiry();
        sessions.put(token, new ManagerSession(user.getId(), user.getName(), user.getRole(), expiresAt));
        return new ManagerSessionResponse(
            user.getId(),
            user.getName(),
            user.getRole(),
            token,
            expiresAt,
            effectiveTimeoutMinutes()
        );
    }

    public ManagerSessionResponse validate(String authorizationHeader) {
        String token = extractToken(authorizationHeader);
        if (token == null) {
            throw unauthorized();
        }
        ManagerSession session = sessions.get(token);
        if (session == null || !Instant.now().isBefore(session.expiresAt)) {
            sessions.remove(token);
            throw unauthorized();
        }
        session.expiresAt = expiry();
        return new ManagerSessionResponse(
            session.id,
            session.name,
            session.role,
            token,
            session.expiresAt,
            effectiveTimeoutMinutes()
        );
    }

    public StaffUserResponse validateUser(String authorizationHeader) {
        ManagerSessionResponse session = validate(authorizationHeader);
        return new StaffUserResponse(session.getId(), session.getName(), session.getRole());
    }

    public void invalidate(String authorizationHeader) {
        String token = extractToken(authorizationHeader);
        if (token != null) {
            sessions.remove(token);
        }
    }

    private String extractToken(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith(BEARER_PREFIX)) {
            return null;
        }
        String token = authorizationHeader.substring(BEARER_PREFIX.length()).trim();
        return token.isEmpty() ? null : token;
    }

    private Instant expiry() {
        return Instant.now().plusSeconds(effectiveTimeoutMinutes() * 60);
    }

    private long effectiveTimeoutMinutes() {
        return Math.max(1, timeoutMinutes);
    }

    private void cleanupExpired() {
        Instant now = Instant.now();
        sessions.entrySet().removeIf((entry) -> !now.isBefore(entry.getValue().expiresAt));
    }

    private ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Manager session expired.");
    }

    private static class ManagerSession {
        private final Long id;
        private final String name;
        private final String role;
        private volatile Instant expiresAt;

        private ManagerSession(Long id, String name, String role, Instant expiresAt) {
            this.id = id;
            this.name = name;
            this.role = role;
            this.expiresAt = expiresAt;
        }
    }
}
