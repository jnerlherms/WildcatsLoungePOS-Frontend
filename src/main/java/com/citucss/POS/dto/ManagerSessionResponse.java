package com.citucss.POS.dto;

import java.time.Instant;

public class ManagerSessionResponse {
    private Long id;
    private String name;
    private String role;
    private String token;
    private Instant expiresAt;
    private long timeoutMinutes;

    public ManagerSessionResponse() {}

    public ManagerSessionResponse(
        Long id,
        String name,
        String role,
        String token,
        Instant expiresAt,
        long timeoutMinutes
    ) {
        this.id = id;
        this.name = name;
        this.role = role;
        this.token = token;
        this.expiresAt = expiresAt;
        this.timeoutMinutes = timeoutMinutes;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public long getTimeoutMinutes() { return timeoutMinutes; }
    public void setTimeoutMinutes(long timeoutMinutes) { this.timeoutMinutes = timeoutMinutes; }
}
