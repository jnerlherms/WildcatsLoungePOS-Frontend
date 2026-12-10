package com.citucss.POS.controller;

import java.util.List;
import java.util.Map;
import com.citucss.POS.dto.StaffSessionResponse;
import com.citucss.POS.dto.StaffPreferenceRequest;
import com.citucss.POS.dto.StaffPreferenceResponse;
import com.citucss.POS.dto.StaffUserLoginRequest;
import com.citucss.POS.dto.StaffUserResponse;
import com.citucss.POS.exception.RateLimitException;
import com.citucss.POS.service.RateLimitService;
import com.citucss.POS.service.StaffPreferenceService;
import com.citucss.POS.service.StaffSessionService;
import com.citucss.POS.service.StaffUserService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/staff-users")
public class StaffUserController {
    private final StaffUserService staffUserService;
    private final StaffSessionService staffSessionService;
    private final StaffPreferenceService staffPreferenceService;
    private final RateLimitService rateLimitService;

    public StaffUserController(
        StaffUserService staffUserService,
        StaffSessionService staffSessionService,
        StaffPreferenceService staffPreferenceService,
        RateLimitService rateLimitService
    ) {
        this.staffUserService = staffUserService;
        this.staffSessionService = staffSessionService;
        this.staffPreferenceService = staffPreferenceService;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping("/login")
    public StaffSessionResponse login(
        @RequestBody StaffUserLoginRequest request,
        HttpServletRequest httpRequest
    ) {
        StaffUserResponse user = authenticate(request, httpRequest);
        return staffSessionService.create(user);
    }

    @GetMapping("/staff-session")
    public StaffSessionResponse staffSession(
        @RequestHeader(value = StaffSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        return staffSessionService.validate(authorization);
    }

    @GetMapping("/preferences")
    public StaffPreferenceResponse getPreferences(
        @RequestHeader(value = StaffSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        StaffSessionResponse session = staffSessionService.validate(authorization);
        return staffPreferenceService.get(session.getId());
    }

    @PutMapping("/preferences")
    public StaffPreferenceResponse updatePreferences(
        @RequestHeader(value = StaffSessionService.TOKEN_HEADER, required = false) String authorization,
        @RequestBody StaffPreferenceRequest request
    ) {
        StaffSessionResponse session = staffSessionService.validate(authorization);
        return staffPreferenceService.update(session.getId(), request);
    }

    @PostMapping("/change-pin")
    public StaffUserResponse changePin(
        @RequestHeader(value = StaffSessionService.TOKEN_HEADER, required = false) String authorization,
        @RequestBody Map<String, String> body
    ) {
        StaffSessionResponse session = staffSessionService.validate(authorization);
        String oldPin = body != null ? body.get("oldPin") : null;
        String newPin = body != null ? body.get("newPin") : null;
        return staffUserService.changePin(session.getName(), oldPin, newPin);
    }

    @GetMapping
    public List<StaffUserResponse> getAllUsers() {
        return staffUserService.getAllUsers();
    }

    @PostMapping
    public StaffUserResponse createUser(@RequestBody Map<String, String> body) {
        return staffUserService.createUser(body.get("name"), body.get("role"), body.get("pin"));
    }

    @PutMapping("/{id}")
    public StaffUserResponse updateUser(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return staffUserService.updateUser(id, body.get("name"), body.get("role"), body.get("pin"));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable Long id) {
        staffUserService.deleteUser(id);
    }

    @PatchMapping("/{id}/active")
    public StaffUserResponse toggleActive(@PathVariable Long id, @RequestBody Map<String, Boolean> body) {
        return staffUserService.toggleActive(id, body.getOrDefault("active", true));
    }

    private StaffUserResponse authenticate(
        StaffUserLoginRequest request,
        HttpServletRequest httpRequest
    ) {
        String name = request != null ? request.getName() : null;
        String ip = clientIp(httpRequest);
        long retryAfter = rateLimitService.getLoginRetryAfterSeconds(name, ip);
        if (retryAfter > 0) {
            throw new RateLimitException(
                "Too many login attempts. Please try again later.",
                retryAfter
            );
        }
        try {
            StaffUserResponse user = staffUserService.login(request);
            rateLimitService.clearLoginFailures(name);
            return user;
        } catch (ResponseStatusException ex) {
            // Only invalid credentials should count toward lockout. Forbidden
            // responses such as closed cafe hours or deactivated accounts are
            // not failed login attempts.
            if (ex.getStatusCode().value() == HttpStatus.UNAUTHORIZED.value()) {
                rateLimitService.recordLoginFailure(name, ip);
            }
            throw ex;
        }
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}