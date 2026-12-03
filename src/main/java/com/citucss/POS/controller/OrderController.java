package com.citucss.POS.controller;

import com.citucss.POS.dto.CashPaymentRequest;
import com.citucss.POS.dto.CounterSaleRequest;
import com.citucss.POS.dto.OrderDashboardResponse;
import com.citucss.POS.dto.OrderPageResponse;
import com.citucss.POS.dto.OrderRequest;
import com.citucss.POS.dto.OrderResponse;
import com.citucss.POS.dto.SalesSummaryResponse;
import com.citucss.POS.service.OrderService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/orders")
@CrossOrigin(origins = "http://localhost:5173")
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
    public ResponseEntity<OrderResponse> createOrder(@RequestBody OrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(orderService.createOrder(request));
    }

    @PostMapping("/counter-sale")
    public List<OrderResponse> createCounterSale(@RequestBody CounterSaleRequest request) {
        return orderService.createCounterSale(request);
    }

    @PostMapping("/cleanup-unpaid")
    public Map<String, Integer> cleanupUnpaidOrders() {
        return Map.of("expiredCount", orderService.expireStaleUnpaidOrders());
    }

    @PostMapping("/{id}/pay-cash")
    public OrderResponse payCash(@PathVariable Long id, @RequestBody CashPaymentRequest request) {
        return orderService.payCash(id, request);
    }

    @PostMapping(value = "/{id}/pay-online", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public OrderResponse payOnline(
        @PathVariable Long id,
        @RequestParam("receipt") MultipartFile receipt,
        @RequestParam(value = "amountPaid", required = false) BigDecimal amountPaid,
        @RequestParam(value = "cashierName", required = false) String cashierName
    ) {
        return orderService.payOnline(id, receipt, amountPaid, cashierName);
    }

    @PostMapping("/{id}/notify")
    public OrderResponse notifyOrder(
        @PathVariable Long id,
        @RequestParam(value = "baristaName", required = false) String baristaName
    ) {
        return orderService.notifyOrder(id, baristaName);
    }

    @PostMapping("/{id}/complete")
    public OrderResponse completeOrder(
        @PathVariable Long id,
        @RequestParam(value = "baristaName", required = false) String baristaName
    ) {
        return orderService.completeOrder(id, baristaName);
    }

    @PostMapping("/{id}/void")
    public OrderResponse voidOrder(@PathVariable Long id) {
        return orderService.voidOrder(id);
    }
}

