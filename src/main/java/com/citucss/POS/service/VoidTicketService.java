package com.citucss.POS.service;

import com.citucss.POS.dto.OrderResponse;
import com.citucss.POS.dto.VoidTicketRequest;
import com.citucss.POS.dto.VoidTicketResponse;
import com.citucss.POS.entity.Order;
import com.citucss.POS.entity.VoidTicket;
import com.citucss.POS.repository.OrderRepository;
import com.citucss.POS.repository.VoidTicketRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class VoidTicketService {

    private final VoidTicketRepository voidTicketRepository;
    private final OrderRepository orderRepository;
    private final OrderService orderService;

    public VoidTicketService(
        VoidTicketRepository voidTicketRepository,
        OrderRepository orderRepository,
        OrderService orderService
    ) {
        this.voidTicketRepository = voidTicketRepository;
        this.orderRepository = orderRepository;
        this.orderService = orderService;
    }

    public List<VoidTicketResponse> getVoidTickets(String status) {
        List<VoidTicket> tickets;
        if (status != null && !status.isBlank()) {
            tickets = voidTicketRepository.findByStatusOrderByRequestedAtDesc(status.trim().toUpperCase());
        } else {
            tickets = voidTicketRepository.findAllByOrderByRequestedAtDesc();
        }
        return tickets.stream().map(this::toResponse).toList();
    }

    @Transactional
    public VoidTicketResponse createVoidTicket(Long orderId, VoidTicketRequest request) {
        if (request == null || request.getReason() == null || request.getReason().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reason is required.");
        }
        Order order = orderRepository.findById(orderId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId));
        String status = order.getStatus();
        if ("VOIDED".equalsIgnoreCase(status) || "EXPIRED".equalsIgnoreCase(status) || "COMPLETED".equalsIgnoreCase(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order is already " + status.toLowerCase() + ".");
        }
        voidTicketRepository.findFirstByOrderIdAndStatus(orderId, "PENDING").ifPresent(existing -> {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A pending void request already exists for this order.");
        });

        VoidTicket ticket = new VoidTicket();
        ticket.setOrder(order);
        ticket.setReason(request.getReason().trim());
        String requestedBy = request.getRequestedBy() != null ? request.getRequestedBy().trim() : "";
        if (requestedBy.isEmpty() && order.getCashierName() != null) {
            requestedBy = order.getCashierName().trim();
        }
        ticket.setRequestedBy(requestedBy.isEmpty() ? null : requestedBy);
        ticket.setRequestedAt(LocalDateTime.now());
        ticket.setStatus("PENDING");
        return toResponse(voidTicketRepository.save(ticket));
    }

    @Transactional
    public VoidTicketResponse approveVoidTicket(Long id, String reviewedBy) {
        VoidTicket ticket = voidTicketRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Void ticket not found: " + id));
        if (!"PENDING".equalsIgnoreCase(ticket.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only pending void tickets can be approved.");
        }
        Order order = ticket.getOrder();
        String orderStatus = order.getStatus();
        if (!"VOIDED".equalsIgnoreCase(orderStatus) && !"EXPIRED".equalsIgnoreCase(orderStatus)) {
            orderService.voidOrder(order.getId());
        }
        ticket.setStatus("APPROVED");
        ticket.setReviewedAt(LocalDateTime.now());
        ticket.setReviewedBy(reviewedBy != null && !reviewedBy.isBlank() ? reviewedBy.trim() : "Manager");
        return toResponse(voidTicketRepository.save(ticket));
    }

    @Transactional
    public void cancelVoidTicket(Long id) {
        VoidTicket ticket = voidTicketRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Void ticket not found: " + id));
        if (!"PENDING".equalsIgnoreCase(ticket.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only pending void tickets can be cancelled.");
        }
        voidTicketRepository.delete(ticket);
    }

    @Transactional
    public VoidTicketResponse rejectVoidTicket(Long id, String reviewedBy) {
        VoidTicket ticket = voidTicketRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Void ticket not found: " + id));
        if (!"PENDING".equalsIgnoreCase(ticket.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only pending void tickets can be rejected.");
        }
        ticket.setStatus("REJECTED");
        ticket.setReviewedAt(LocalDateTime.now());
        ticket.setReviewedBy(reviewedBy != null && !reviewedBy.isBlank() ? reviewedBy.trim() : "Manager");
        return toResponse(voidTicketRepository.save(ticket));
    }

    private VoidTicketResponse toResponse(VoidTicket ticket) {
        Order order = ticket.getOrder();
        OrderResponse orderResponse = orderService.toResponse(order);
        VoidTicketResponse response = new VoidTicketResponse();
        response.setId(ticket.getId());
        response.setOrderId(order.getId());
        response.setOrderNumber(order.getOrderNumber());
        response.setCustomerName(order.getCustomerName());
        response.setReason(ticket.getReason());
        response.setRequestedBy(ticket.getRequestedBy());
        response.setRequestedAt(ticket.getRequestedAt());
        response.setStatus(ticket.getStatus());
        response.setReviewedAt(ticket.getReviewedAt());
        response.setReviewedBy(ticket.getReviewedBy());
        response.setOrder(orderResponse);
        return response;
    }
}
