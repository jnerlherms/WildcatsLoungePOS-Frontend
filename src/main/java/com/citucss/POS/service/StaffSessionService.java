package com.citucss.POS.service;

import com.citucss.POS.dto.StaffSessionResponse;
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
public class StaffSessionService {
    public static final String TOKEN_HEADER = "Authorization";
    private static final String BEARER_PREFIX = "Bearer ";

    private final Map<String, StaffSession> sessions = new ConcurrentHashMap<>();
    private final Map<Long, String> activeTokenByUserId = new ConcurrentHashMap<>();

    @Value("${app.staff.session-timeout-minutes:720}")
    private long timeoutMinutes;

    public StaffSessionResponse create(StaffUserResponse user) {
        cleanupExpired();
        String previousToken = activeTokenByUserId.get(user.getId());
        if (previousToken != null) {
            sessions.remove(previousToken);
        }

        String token = UUID.randomUUID().toString();
        Instant expiresAt = expiry();
        sessions.put(token, new StaffSession(user.getId(), user.getName(), user.getRole(), expiresAt));
        activeTokenByUserId.put(user.getId(), token);
        return new StaffSessionResponse(
            user.getId(),
            user.getName(),
            user.getRole(),
            token,
            expiresAt,
            effectiveTimeoutMinutes()
        );
    }

    public StaffSessionResponse validate(String authorizationHeader) {
        String token = extractToken(authorizationHeader);
        if (token == null) {
            throw unauthorized();
        }
        StaffSession session = sessions.get(token);
        if (session == null || !Instant.now().isBefore(session.expiresAt)) {
            sessions.remove(token);
            if (session != null) {
                activeTokenByUserId.remove(session.id, token);
            }
            throw unauthorized();
        }
        session.expiresAt = expiry();
        return new StaffSessionResponse(
            session.id,
            session.name,
            session.role,
            token,
            session.expiresAt,
            effectiveTimeoutMinutes()
        );
    }

    public StaffUserResponse validateUser(String authorizationHeader) {
        StaffSessionResponse session = validate(authorizationHeader);
        return new StaffUserResponse(session.getId(), session.getName(), session.getRole());
    }

    public void invalidate(String authorizationHeader) {
        String token = extractToken(authorizationHeader);
        if (token == null) return;
        StaffSession session = sessions.remove(token);
        if (session != null) {
            activeTokenByUserId.remove(session.id, token);
        }
    }

    public String extractToken(String authorizationHeader) {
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
        sessions.entrySet().removeIf((entry) -> {
            boolean expired = !now.isBefore(entry.getValue().expiresAt);
            if (expired) {
                activeTokenByUserId.remove(entry.getValue().id, entry.getKey());
            }
            return expired;
        });
    }

    private ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session expired. Please log in again.");
    }

    private static class StaffSession {
        private final Long id;
        private final String name;
        private final String role;
        private volatile Instant expiresAt;

        private StaffSession(Long id, String name, String role, Instant expiresAt) {
            this.id = id;
            this.name = name;
            this.role = role;
            this.expiresAt = expiresAt;
        }
    }
}