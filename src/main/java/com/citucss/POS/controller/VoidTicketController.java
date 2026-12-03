package com.citucss.POS.controller;

import com.citucss.POS.dto.VoidTicketRequest;
import com.citucss.POS.dto.VoidTicketResponse;
import com.citucss.POS.service.VoidTicketService;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/void-tickets")
@CrossOrigin(origins = "http://localhost:5173")
public class VoidTicketController {

    private final VoidTicketService voidTicketService;

    public VoidTicketController(VoidTicketService voidTicketService) {
        this.voidTicketService = voidTicketService;
    }

    @GetMapping
    public List<VoidTicketResponse> getVoidTickets(
        @RequestParam(required = false) String status
    ) {
        return voidTicketService.getVoidTickets(status);
    }

    @PostMapping("/orders/{orderId}")
    @ResponseStatus(HttpStatus.CREATED)
    public VoidTicketResponse createVoidTicket(
        @PathVariable Long orderId,
        @RequestBody VoidTicketRequest request
    ) {
        return voidTicketService.createVoidTicket(orderId, request);
    }

    @PostMapping("/{id}/approve")
    public VoidTicketResponse approveVoidTicket(
        @PathVariable Long id,
        @RequestBody(required = false) VoidTicketRequest request
    ) {
        String reviewedBy = request != null ? request.getRequestedBy() : null;
        return voidTicketService.approveVoidTicket(id, reviewedBy);
    }

    @PostMapping("/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelVoidTicket(@PathVariable Long id) {
        voidTicketService.cancelVoidTicket(id);
    }

    @PostMapping("/{id}/reject")
    public VoidTicketResponse rejectVoidTicket(
        @PathVariable Long id,
        @RequestBody(required = false) VoidTicketRequest request
    ) {
        String reviewedBy = request != null ? request.getRequestedBy() : null;
        return voidTicketService.rejectVoidTicket(id, reviewedBy);
    }
}
