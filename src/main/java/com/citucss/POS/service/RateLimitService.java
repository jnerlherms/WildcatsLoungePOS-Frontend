package com.citucss.POS.service;

import java.time.Duration;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class RateLimitService {

    private static final long CLEANUP_INTERVAL_MS = 5 * 60 * 1000L;

    private final ConcurrentMap<String, WindowCounter> counters = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, LoginFailures> loginFailures = new ConcurrentHashMap<>();

    @Value("${app.rate-limit.login.max-failures:5}")
    private int loginMaxFailures;

    @Value("${app.rate-limit.login.ip-max-failures:20}")
    private int loginIpMaxFailures;

    @Value("${app.rate-limit.login.lock-minutes:15}")
    private long loginLockMinutes;

    public long consume(String key, int limit, Duration window) {
        long now = System.currentTimeMillis();
        long windowMillis = window.toMillis();
        WindowCounter counter = counters.compute(key, (k, existing) -> {
            if (existing == null || now >= existing.resetAt) {
                return new WindowCounter(1, now + windowMillis);
            }
            existing.count += 1;
            return existing;
        });
        return counter.count > limit ? secondsUntil(counter.resetAt, now) : 0;
    }

    public long getLoginRetryAfterSeconds(String name, String ip) {
        long now = System.currentTimeMillis();
        return Math.max(
            remainingLockSeconds(loginFailures.get(nameKey(name)), now),
            remainingLockSeconds(loginFailures.get(ipKey(ip)), now)
        );
    }

    public void recordLoginFailure(String name, String ip) {
        long now = System.currentTimeMillis();
        long windowMillis = Duration.ofMinutes(loginLockMinutes).toMillis();
        long lockMillis = windowMillis;
        recordFailure(nameKey(name), loginMaxFailures, now, windowMillis, lockMillis);
        recordFailure(ipKey(ip), loginIpMaxFailures, now, windowMillis, lockMillis);
    }

    public void clearLoginFailures(String name) {
        loginFailures.remove(nameKey(name));
    }

    @Scheduled(fixedRate = CLEANUP_INTERVAL_MS)
    public void cleanupExpiredEntries() {
        long now = System.currentTimeMillis();
        counters.entrySet().removeIf((entry) -> now >= entry.getValue().resetAt);
        loginFailures.entrySet().removeIf((entry) -> {
            LoginFailures failures = entry.getValue();
            return now >= failures.windowEnd && now >= failures.lockedUntil;
        });
    }

    private void recordFailure(
        String key,
        int maxFailures,
        long now,
        long windowMillis,
        long lockMillis
    ) {
        loginFailures.compute(key, (k, existing) -> {
            LoginFailures failures = existing;
            if (failures == null || now >= failures.windowEnd) {
                failures = new LoginFailures();
                failures.windowEnd = now + windowMillis;
            }
            failures.failures += 1;
            if (failures.failures >= maxFailures) {
                failures.lockedUntil = Math.max(failures.lockedUntil, now + lockMillis);
            }
            return failures;
        });
    }

    private long remainingLockSeconds(LoginFailures failures, long now) {
        if (failures == null || now >= failures.lockedUntil) {
            return 0;
        }
        return secondsUntil(failures.lockedUntil, now);
    }

    private long secondsUntil(long timestamp, long now) {
        if (timestamp <= now) {
            return 0;
        }
        return Math.max(1, (timestamp - now + 999) / 1000);
    }

    private String nameKey(String name) {
        String normalized = name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
        return "login-name:" + normalized;
    }

    private String ipKey(String ip) {
        String normalized = ip == null ? "" : ip.trim();
        return "login-ip:" + normalized;
    }

    private static final class WindowCounter {
        private int count;
        private final long resetAt;

        private WindowCounter(int count, long resetAt) {
            this.count = count;
            this.resetAt = resetAt;
        }
    }

    private static final class LoginFailures {
        private int failures;
        private long windowEnd;
        private long lockedUntil;
    }
}
