package com.citucss.POS.controller;

import java.util.List;
import java.util.Map;
import com.citucss.POS.dto.ManagerSessionResponse;
import com.citucss.POS.dto.StaffSessionResponse;
import com.citucss.POS.dto.StaffUserLoginRequest;
import com.citucss.POS.dto.StaffUserResponse;
import com.citucss.POS.exception.RateLimitException;
import com.citucss.POS.service.ManagerSessionService;
import com.citucss.POS.service.RateLimitService;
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
    private final ManagerSessionService managerSessionService;
    private final StaffSessionService staffSessionService;
    private final RateLimitService rateLimitService;

    public StaffUserController(
        StaffUserService staffUserService,
        ManagerSessionService managerSessionService,
        StaffSessionService staffSessionService,
        RateLimitService rateLimitService
    ) {
        this.staffUserService = staffUserService;
        this.managerSessionService = managerSessionService;
        this.staffSessionService = staffSessionService;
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
        @RequestHeader(value = ManagerSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        return staffSessionService.validate(authorization);
    }

    @PostMapping("/staff-logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void staffLogout(
        @RequestHeader(value = ManagerSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        staffSessionService.invalidate(authorization);
    }

    @PostMapping("/manager-login")
    public ManagerSessionResponse managerLogin(
        @RequestBody StaffUserLoginRequest request,
        HttpServletRequest httpRequest
    ) {
        StaffUserLoginRequest managerRequest = new StaffUserLoginRequest();
        managerRequest.setName(request.getName());
        managerRequest.setPin(request.getPin());
        managerRequest.setRole("MANAGER");
        StaffUserResponse user = authenticate(managerRequest, httpRequest);
        return managerSessionService.create(user);
    }

    @GetMapping("/session")
    public ManagerSessionResponse session(
        @RequestHeader(value = ManagerSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        return managerSessionService.validate(authorization);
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
            int status = ex.getStatusCode().value();
            if (
                status == HttpStatus.UNAUTHORIZED.value() ||
                status == HttpStatus.FORBIDDEN.value()
            ) {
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