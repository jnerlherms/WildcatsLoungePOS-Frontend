package com.citucss.POS.controller;

import com.citucss.POS.dto.ManagerSessionResponse;
import com.citucss.POS.dto.StaffSessionResponse;
import com.citucss.POS.dto.StaffUserLoginRequest;
import com.citucss.POS.dto.StaffUserResponse;
import com.citucss.POS.service.ManagerSessionService;
import com.citucss.POS.service.StaffSessionService;
import com.citucss.POS.service.StaffUserService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/staff-users")
public class StaffUserController {
    private final StaffUserService staffUserService;
    private final ManagerSessionService managerSessionService;
    private final StaffSessionService staffSessionService;

    public StaffUserController(
        StaffUserService staffUserService,
        ManagerSessionService managerSessionService,
        StaffSessionService staffSessionService
    ) {
        this.staffUserService = staffUserService;
        this.managerSessionService = managerSessionService;
        this.staffSessionService = staffSessionService;
    }

    @PostMapping("/login")
    public StaffSessionResponse login(@RequestBody StaffUserLoginRequest request) {
        StaffUserResponse user = staffUserService.login(request);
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
    public ManagerSessionResponse managerLogin(@RequestBody StaffUserLoginRequest request) {
        StaffUserLoginRequest managerRequest = new StaffUserLoginRequest();
        managerRequest.setName(request.getName());
        managerRequest.setPin(request.getPin());
        managerRequest.setRole("MANAGER");
        StaffUserResponse user = staffUserService.login(managerRequest);
        return managerSessionService.create(user);
    }

    @GetMapping("/session")
    public ManagerSessionResponse session(
        @RequestHeader(value = ManagerSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        return managerSessionService.validate(authorization);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(
        @RequestHeader(value = ManagerSessionService.TOKEN_HEADER, required = false) String authorization
    ) {
        managerSessionService.invalidate(authorization);
    }
}