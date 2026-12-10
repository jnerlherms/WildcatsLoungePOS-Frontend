package com.citucss.POS.dto;

import java.time.Instant;

public record MenuSessionResponse(
    boolean valid,
    String sessionId,
    Instant createdAt,
    Instant lastSeenAt,
    Instant expiresAt
) {}
