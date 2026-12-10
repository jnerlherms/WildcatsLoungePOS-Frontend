package com.citucss.POS.controller;

import com.citucss.POS.dto.CashPaymentRequest;
import com.citucss.POS.dto.CounterSaleRequest;
import com.citucss.POS.dto.OrderDashboardResponse;
import com.citucss.POS.dto.OrderRequest;
import com.citucss.POS.dto.OrderResponse;
import com.citucss.POS.dto.SalesSummaryResponse;
import com.citucss.POS.service.OrderService;
import com.citucss.POS.service.MenuSessionService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public Object getOrders(
        @RequestParam(required = false) String status,
        @RequestParam(required = false) Integer page,
        @RequestParam(required = false) Integer size
    ) {
        if (page != null || size != null) {
            return orderService.getOrdersPage(page != null ? page : 0, size != null ? size : 10);
        }
        return orderService.getOrders(status);
    }

    @GetMapping("/{id}")
    public OrderResponse getOrderById(@PathVariable Long id) {
        return orderService.getOrderById(id);
    }

    @GetMapping("/summary")
    public SalesSummaryResponse getSalesSummary(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        if (startDate != null || endDate != null) {
            return orderService.getSalesSummary(startDate, endDate);
        }
        return orderService.getSalesSummary(date);
    }

    @GetMapping("/dashboard")
    public OrderDashboardResponse getDashboard(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        return orderService.getDashboard(date);
    }

    @PostMapping
    public ResponseEntity<OrderResponse> createOrder(
        @RequestBody OrderRequest request,
        @RequestHeader(value = MenuSessionService.HEADER, required = false) String menuSessionId
    ) {
        OrderResponse created = orderService.createOrder(request, menuSessionId);
        SseController.broadcast("orders-updated", created);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping(value = "/counter-sale", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public List<OrderResponse> createCounterSale(
        @RequestPart("payload") CounterSaleRequest request,
        @RequestPart(value = "receipt", required = false) MultipartFile receipt
    ) {
        List<OrderResponse> res = orderService.createCounterSale(request, receipt);
        SseController.broadcast("orders-updated", res);
        return res;
    }

    @PostMapping("/cleanup-unpaid")
    public Map<String, Integer> cleanupUnpaidOrders() {
        int count = orderService.expireStaleUnpaidOrders();
        if (count > 0) {
            SseController.broadcast("orders-updated", count);
        }
        return Map.of("expiredCount", count);
    }

    @PostMapping("/{id}/pay-cash")
    public OrderResponse payCash(@PathVariable Long id, @RequestBody CashPaymentRequest request) {
        OrderResponse res = orderService.payCash(id, request);
        SseController.broadcast("orders-updated", res);
        return res;
    }

    @PostMapping(value = "/{id}/pay-online", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public OrderResponse payOnline(
        @PathVariable Long id,
        @RequestParam("receipt") MultipartFile receipt,
        @RequestParam(value = "amountPaid", required = false) BigDecimal amountPaid,
        @RequestParam(value = "staff1", required = false) String staff1
    ) {
        OrderResponse res = orderService.payOnline(id, receipt, amountPaid, staff1);
        SseController.broadcast("orders-updated", res);
        return res;
    }

    @PostMapping("/{id}/notify")
    public OrderResponse notifyOrder(
        @PathVariable Long id,
        @RequestParam(value = "staff2", required = false) String staff2
    ) {
        OrderResponse res = orderService.notifyOrder(id, staff2);
        SseController.broadcast("orders-updated", res);
        return res;
    }

    @PostMapping("/{id}/complete")
    public OrderResponse completeOrder(
        @PathVariable Long id,
        @RequestParam(value = "staff2", required = false) String staff2
    ) {
        OrderResponse res = orderService.completeOrder(id, staff2);
        SseController.broadcast("orders-updated", res);
        return res;
    }

    @PostMapping("/{id}/void")
    public OrderResponse voidOrder(@PathVariable Long id) {
        OrderResponse res = orderService.voidOrder(id);
        SseController.broadcast("orders-updated", res);
        return res;
    }
}

