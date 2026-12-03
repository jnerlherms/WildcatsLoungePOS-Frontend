package com.citucss.POS.controller;

import com.citucss.POS.service.QrAccessService;
import java.util.Map;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/qr")
@CrossOrigin(origins = "http://localhost:5173")
public class QrAccessController {

    private final QrAccessService qrAccessService;

    public QrAccessController(QrAccessService qrAccessService) {
        this.qrAccessService = qrAccessService;
    }

    @GetMapping
    public Map<String, String> getQrToken() {
        return Map.of("token", qrAccessService.getToken());
    }

    @GetMapping("/verify")
    public Map<String, Boolean> verifyQrToken(@RequestParam(required = false) String token) {
        return Map.of("valid", qrAccessService.verifyToken(token));
    }

    @PostMapping("/regenerate")
    public Map<String, String> regenerateQrToken() {
        return Map.of("token", qrAccessService.regenerateToken());
    }
}
