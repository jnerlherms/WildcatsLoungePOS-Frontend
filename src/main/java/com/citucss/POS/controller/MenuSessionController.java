package com.citucss.POS.controller;

import com.citucss.POS.dto.MenuSessionResponse;
import com.citucss.POS.service.MenuSessionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/menu-session")
public class MenuSessionController {

    private final MenuSessionService menuSessionService;

    public MenuSessionController(MenuSessionService menuSessionService) {
        this.menuSessionService = menuSessionService;
    }

    /** Opens a new menu session or refreshes the one supplied by the client. */
    @PostMapping
    public MenuSessionResponse open(
        @RequestHeader(value = MenuSessionService.HEADER, required = false) String sessionId
    ) {
        return menuSessionService.open(sessionId);
    }

    /** Reports whether the supplied session is still active. */
    @GetMapping
    public MenuSessionResponse status(
        @RequestHeader(value = MenuSessionService.HEADER, required = false) String sessionId
    ) {
        return menuSessionService.status(sessionId);
    }
}
