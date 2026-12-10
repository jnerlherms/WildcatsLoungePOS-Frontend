package com.citucss.POS.service;

import com.citucss.POS.dto.MenuSessionResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Server-side sessions for the public customer menu.
 *
 * <p>The menu QR is static, so the session is not an access gate. It links a
 * browser to server-managed order limits, lets expired sessions be cleaned up,
 * and gives each menu visit a stable identifier for logging.</p>
 */
@Service
public class MenuSessionService {

    public static final String HEADER = "X-Menu-Session";

    private static final Logger log = LoggerFactory.getLogger(MenuSessionService.class);
    private static final long CLEANUP_INTERVAL_MS = 5 * 60 * 1000L;
    private static final int MAX_SESSIONS = 10_000;

    private final ConcurrentMap<String, MenuSession> sessions = new ConcurrentHashMap<>();

    @Value("${app.menu.session-idle-minutes:60}")
    private long idleMinutes;

    @Value("${app.menu.session-max-hours:8}")
    private long maxHours;

    /**
     * Returns an existing active session, refreshing its idle timer, or creates
     * a new session when the id is missing or expired.
     */
    public MenuSessionResponse open(String existingId) {
        cleanupExpired();
        Instant now = Instant.now();

        MenuSession existing = findActive(existingId, now);
        if (existing != null) {
            synchronized (existing) {
                existing.lastSeenAt = now;
                existing.expiresAt = earlier(expiryFromNow(now), existing.absoluteExpiresAt);
            }
            log.debug("Refreshed menu session {}", shortId(existing.id));
            return toResponse(existing);
        }

        enforceCapacity();
        String id = UUID.randomUUID().toString().replace("-", "");
        Instant absoluteExpiresAt = now.plus(Duration.ofHours(maxHours));
        Instant expiresAt = earlier(expiryFromNow(now), absoluteExpiresAt);
        MenuSession created = new MenuSession(id, now, now, absoluteExpiresAt, expiresAt);
        sessions.put(id, created);
        log.info("Opened menu session {} (active={})", shortId(id), sessions.size());
        return toResponse(created);
    }

    /** Validates a session id and slides its idle expiration when still active. */
    public boolean isValid(String id) {
        if (id == null || id.isBlank()) {
            return false;
        }
        Instant now = Instant.now();
        MenuSession session = findActive(id.trim(), now);
        if (session == null) {
            if (sessions.remove(id.trim()) != null) {
                log.info("Rejected expired menu session {}", shortId(id.trim()));
            } else {
                log.debug("Rejected unknown menu session {}", shortId(id.trim()));
            }
            return false;
        }
        synchronized (session) {
            session.lastSeenAt = now;
            session.expiresAt = earlier(expiryFromNow(now), session.absoluteExpiresAt);
        }
        return true;
    }

    public MenuSessionResponse status(String id) {
        MenuSession session = findActive(id, Instant.now());
        return session == null
            ? new MenuSessionResponse(false, null, null, null, null)
            : toResponse(session);
    }

    public int activeCount() {
        cleanupExpired();
        return sessions.size();
    }

    @Scheduled(fixedRate = CLEANUP_INTERVAL_MS)
    public void cleanupExpired() {
        Instant now = Instant.now();
        int before = sessions.size();
        sessions.entrySet().removeIf((entry) -> !entry.getValue().isActive(now));
        int removed = before - sessions.size();
        if (removed > 0) {
            log.info("Expired {} menu session(s); {} active", removed, sessions.size());
        }
    }

    private MenuSession findActive(String id, Instant now) {
        if (id == null || id.isBlank()) {
            return null;
        }
        MenuSession session = sessions.get(id.trim());
        return session != null && session.isActive(now) ? session : null;
    }

    private void enforceCapacity() {
        if (sessions.size() < MAX_SESSIONS) {
            return;
        }
        cleanupExpired();
        if (sessions.size() < MAX_SESSIONS) {
            return;
        }
        sessions.values().stream()
            .min(Comparator.comparing((session) -> session.createdAt))
            .map((session) -> session.id)
            .ifPresent((oldest) -> {
                sessions.remove(oldest);
                log.warn(
                    "Menu session capacity reached; evicted oldest session {}",
                    shortId(oldest)
                );
            });
    }

    private Instant expiryFromNow(Instant now) {
        return now.plus(Duration.ofMinutes(idleMinutes));
    }

    private MenuSessionResponse toResponse(MenuSession session) {
        synchronized (session) {
            return new MenuSessionResponse(
                true,
                session.id,
                session.createdAt,
                session.lastSeenAt,
                session.expiresAt
            );
        }
    }

    private static Instant earlier(Instant a, Instant b) {
        return a.isBefore(b) ? a : b;
    }

    private static String shortId(String id) {
        if (id == null) {
            return "?";
        }
        return id.length() <= 8 ? id : id.substring(0, 8);
    }

    private static final class MenuSession {
        private final String id;
        private final Instant createdAt;
        private final Instant absoluteExpiresAt;
        private volatile Instant lastSeenAt;
        private volatile Instant expiresAt;

        private MenuSession(
            String id,
            Instant createdAt,
            Instant lastSeenAt,
            Instant absoluteExpiresAt,
            Instant expiresAt
        ) {
            this.id = id;
            this.createdAt = createdAt;
            this.lastSeenAt = lastSeenAt;
            this.absoluteExpiresAt = absoluteExpiresAt;
            this.expiresAt = expiresAt;
        }

        private boolean isActive(Instant now) {
            return now.isBefore(expiresAt) && now.isBefore(absoluteExpiresAt);
        }
    }
}
