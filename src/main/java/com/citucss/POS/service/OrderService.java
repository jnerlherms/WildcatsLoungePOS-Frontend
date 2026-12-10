package com.citucss.POS.service;

import com.citucss.POS.dto.CashPaymentRequest;
import com.citucss.POS.dto.CounterSaleRequest;
import com.citucss.POS.dto.OrderDashboardResponse;
import com.citucss.POS.dto.OrderItemRequest;
import com.citucss.POS.dto.OrderItemResponse;
import com.citucss.POS.dto.OrderPageResponse;
import com.citucss.POS.dto.OrderRequest;
import com.citucss.POS.dto.OrderResponse;
import com.citucss.POS.dto.SalesSummaryResponse;
import com.citucss.POS.entity.Order;
import com.citucss.POS.entity.OrderItem;
import com.citucss.POS.entity.Product;
import com.citucss.POS.repository.OrderRepository;
import com.citucss.POS.repository.ProductRepository;
import com.citucss.POS.repository.StaffShiftRepository;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderService {

    private static final Logger log = LoggerFactory.getLogger(OrderService.class);
    private static final DateTimeFormatter ORDER_NUM_TIME = DateTimeFormatter.ofPattern("yyddMM-HHmmss");
    private static final LocalTime LUNCH_START = LocalTime.of(12, 0);
    private static final LocalTime LUNCH_END = LocalTime.of(13, 0);
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("png", "jpg", "jpeg", "webp", "gif");
    private static final Pattern SIZE_OPTION_OBJECT =
        Pattern.compile("\\{[^{}]*\\}");
    private static final Pattern SIZE_OPTION_NAME =
        Pattern.compile("\"name\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
    private static final Pattern SIZE_OPTION_MODE =
        Pattern.compile("\"mode\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern SIZE_OPTION_AMOUNT =
        Pattern.compile("\"amount\"\\s*:\\s*(?:\"([^\"]*)\"|(null|-?\\d+(?:\\.\\d+)?))");

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final StaffShiftRepository staffShiftRepository;
    private final MenuSessionService menuSessionService;
    private final Path receiptsDir;
    private final String supabaseUrl;
    private final String supabaseServiceKey;
    private final String supabaseStorageBucket;
    private final HttpClient httpClient;
    private final long unpaidTimeoutMinutes;
    private final int maxActiveOrdersPerClient;
    private final int maxActiveOrdersPerName;
    private final long orderCooldownSeconds;

    @Value("${app.timezone:Asia/Manila}")
    private String appTimezone;

    private java.time.ZoneId zoneId() {
        try {
            return java.time.ZoneId.of(appTimezone);
        } catch (Exception ex) {
            return java.time.ZoneId.of("Asia/Manila");
        }
    }

    private LocalDate businessToday() {
        return LocalDate.now(zoneId());
    }

    private LocalDateTime businessNow() {
        return LocalDateTime.now(zoneId());
    }

    public OrderService(
        OrderRepository orderRepository,
        ProductRepository productRepository,
        StaffShiftRepository staffShiftRepository,
        MenuSessionService menuSessionService,
        @Value("${app.upload.dir:uploads}") String uploadDir,
        @Value("${app.supabase.url:}") String supabaseUrl,
        @Value("${app.supabase.service-key:}") String supabaseServiceKey,
        @Value("${app.supabase.storage-bucket:receipts}") String supabaseStorageBucket,
        @Value("${app.orders.unpaid-timeout-minutes:5}") long unpaidTimeoutMinutes,
        @Value("${app.orders.max-active-per-client:2}") int maxActiveOrdersPerClient,
        @Value("${app.orders.max-active-per-name:3}") int maxActiveOrdersPerName,
        @Value("${app.orders.cooldown-seconds:60}") long orderCooldownSeconds
    ) {
        this.orderRepository = orderRepository;
        this.productRepository = productRepository;
        this.staffShiftRepository = staffShiftRepository;
        this.menuSessionService = menuSessionService;
        this.receiptsDir = Paths.get(uploadDir).toAbsolutePath().normalize().resolve("receipts");
        this.supabaseUrl = trimTrailingSlash(supabaseUrl);
        this.supabaseServiceKey = supabaseServiceKey == null ? "" : supabaseServiceKey.trim();
        this.supabaseStorageBucket = supabaseStorageBucket == null ? "receipts" : supabaseStorageBucket.trim();
        this.httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        this.unpaidTimeoutMinutes = unpaidTimeoutMinutes;
        this.maxActiveOrdersPerClient = maxActiveOrdersPerClient;
        this.maxActiveOrdersPerName = maxActiveOrdersPerName;
        this.orderCooldownSeconds = orderCooldownSeconds;
    }

    public List<OrderResponse> getOrders(String status) {
        List<Order> orders = (status != null && !status.isBlank())
            ? orderRepository.findByStatusOrderByCreatedAtAsc(status.trim().toUpperCase())
            : orderRepository.findAllByOrderByCreatedAtDesc();
        return orders.stream().map(this::toResponse).toList();
    }

    public OrderPageResponse getOrdersPage(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<Order> result = orderRepository.findAllByOrderByCreatedAtDesc(pageable);
        List<OrderResponse> items = result.getContent().stream().map(this::toResponse).toList();
        return new OrderPageResponse(items, result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    public OrderDashboardResponse getDashboard(LocalDate date) {
        LocalDate targetDate = date != null ? date : businessToday();
        LocalDateTime start = targetDate.atStartOfDay();
        LocalDateTime end = targetDate.plusDays(1).atStartOfDay().minusNanos(1);
        List<String> collectedStatuses = List.of("PAID", "READY", "COMPLETED");
        long awaitingPayment = orderRepository.countByStatus("PENDING_PAYMENT");
        long inBaristaQueue = orderRepository.countByStatusIn(List.of("PAID", "READY"));
        long completedToday = orderRepository.countByStatusAndCompletedAtBetween("COMPLETED", start, end);
        BigDecimal collectedSalesToday = orderRepository.sumCollectedSales(collectedStatuses, start, end);
        if (collectedSalesToday == null) collectedSalesToday = BigDecimal.ZERO;
        return new OrderDashboardResponse(awaitingPayment, inBaristaQueue, completedToday, collectedSalesToday);
    }

    public OrderResponse getOrderById(Long id) {
        return toResponse(findOrderOrThrow(id));
    }

    @Transactional
    public OrderResponse createOrder(OrderRequest request, String menuSessionId) {
        if (!menuSessionService.isValid(menuSessionId)) {
            log.warn("Rejected online order: missing or expired menu session");
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Menu session expired. Please reopen the menu from the QR code."
            );
        }
        if (request.getCustomerName() == null || request.getCustomerName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Customer name is required.");
        }
        String customerName = request.getCustomerName().trim();
        String clientId = request.getClientId() == null ? "" : request.getClientId().trim();
        if (clientId.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Customer session is required. Please refresh the menu and try again."
            );
        }

        String paymentMethod = request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank()
            ? request.getPaymentMethod().trim().toUpperCase()
            : "CASH";
        if (!"CASH".equals(paymentMethod) && !"ONLINE".equals(paymentMethod)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment method must be CASH or ONLINE.");
        }

        String orderType = request.getOrderType() != null && !request.getOrderType().isBlank()
            ? request.getOrderType().trim().toUpperCase()
            : "DINE_IN";
        if (!"DINE_IN".equals(orderType) && !"TAKE_OUT".equals(orderType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order type must be DINE_IN or TAKE_OUT.");
        }

        LocalDateTime now = businessNow();
        if (orderRepository.existsByClientIdAndCreatedAtAfter(
            clientId,
            now.minusSeconds(orderCooldownSeconds)
        )) {
            log.warn("Rejected online order: client cooldown active");
            throw new ResponseStatusException(
                HttpStatus.TOO_MANY_REQUESTS,
                "Please wait a moment before placing another order."
            );
        }
        if (orderRepository.countByStatusAndClientId("PENDING_PAYMENT", clientId) >= maxActiveOrdersPerClient) {
            log.warn("Rejected online order: client active-order limit reached");
            throw new ResponseStatusException(
                HttpStatus.TOO_MANY_REQUESTS,
                "You already have active orders. Please wait for payment or expiration before ordering again."
            );
        }
        if (orderRepository.countByStatusAndCustomerNameIgnoreCase(
            "PENDING_PAYMENT",
            customerName
        ) >= maxActiveOrdersPerName) {
            log.warn("Rejected online order: name active-order limit reached");
            throw new ResponseStatusException(
                HttpStatus.TOO_MANY_REQUESTS,
                "Too many active orders for this name. Please wait before ordering again."
            );
        }

        Map<Long, Product> loadedProducts = validateAndReserveStock(request.getItems());
        OrderResponse created = saveCustomerOrder(
            request.getItems(), loadedProducts, customerName, clientId, paymentMethod, orderType,
            "PENDING_PAYMENT", now
        );
        log.info(
            "Created online order {} (total={}, payment={}, type={})",
            created.getOrderNumber(),
            created.getTotalAmount(),
            paymentMethod,
            orderType
        );
        return created;
    }

    private OrderResponse saveCustomerOrder(
        List<OrderItemRequest> items,
        Map<Long, Product> loadedProducts,
        String customerName,
        String clientId,
        String paymentMethod,
        String orderType,
        String status,
        LocalDateTime now
    ) {
        Order order = new Order();
        order.setOrderNumber(generateOrderNumber(now));
        order.setCustomerName(customerName);
        order.setClientId(clientId);
        order.setCreatedAt(now);
        order.setStatus(status);
        order.setPaymentMethod(paymentMethod);
        order.setOrderType(orderType);
        order.setOrderSource("ONLINE_ORDER");

        BigDecimal total = addOrderItems(order, items, loadedProducts);
        order.setTotalAmount(total);
        if ("COMPLETED".equals(status)) {
            order.setPaidAt(now);
            order.setCompletedAt(now);
            order.setAmountPaid(total);
            order.setChangeAmount(BigDecimal.ZERO);
        }
        return toResponse(orderRepository.save(order));
    }

    @Transactional
    public List<OrderResponse> createCounterSale(CounterSaleRequest request, MultipartFile receipt) {
        LocalDateTime now = businessNow();
        boolean lunchBreak = lunchHoldUntil(now) != null;
        String staff1 = request.getStaff1() == null
            ? ""
            : request.getStaff1().trim();
        if (staff1.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                lunchBreak
                    ? "Enter a Cashier or Barista name for lunch-break sales."
                    : "A timed-in cashier is required."
            );
        }
        validateScheduledStaff(staff1);
        String orderType = request.getOrderType() != null && !request.getOrderType().isBlank()
            ? request.getOrderType().trim().toUpperCase()
            : "DINE_IN";
        if (!"DINE_IN".equals(orderType) && !"TAKE_OUT".equals(orderType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order type must be DINE_IN or TAKE_OUT.");
        }
        String paymentMethod = request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank()
            ? request.getPaymentMethod().trim().toUpperCase()
            : "CASH";
        if (!"CASH".equals(paymentMethod) && !"ONLINE".equals(paymentMethod)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment method must be CASH or ONLINE.");
        }
        if ("ONLINE".equals(paymentMethod) && (receipt == null || receipt.isEmpty())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Receipt photo is required for QR payment.");
        }

        Map<Long, Product> loadedProducts = validateAndReserveStock(request.getItems());

        List<OrderItemRequest> pastryItems = new ArrayList<>();
        List<OrderItemRequest> baristaItems = new ArrayList<>();
        for (OrderItemRequest item : request.getItems()) {
            if (requiresBarista(loadedProducts.get(item.getProductId()))) {
                baristaItems.add(item);
            } else {
                pastryItems.add(item);
            }
        }

        // Generate order numbers first so receipt filename can reference the order number(s).
        String pastryOrderNumber = !pastryItems.isEmpty() ? generateOrderNumber(now) : null;
        String drinkOrderNumber = !baristaItems.isEmpty()
            ? generateOrderNumber(now.plusSeconds(pastryOrderNumber != null ? 1 : 0))
            : null;

        // Store receipt proof before creating paid orders (and reference order number in filename).
        String receiptPrefix = "receipt-counter";
        if (pastryOrderNumber != null && drinkOrderNumber != null) {
            receiptPrefix = "receipt-" + pastryOrderNumber + "_" + drinkOrderNumber;
        } else if (drinkOrderNumber != null) {
            receiptPrefix = "receipt-" + drinkOrderNumber;
        } else if (pastryOrderNumber != null) {
            receiptPrefix = "receipt-" + pastryOrderNumber;
        }
        String receiptUrl = "ONLINE".equals(paymentMethod)
            ? storeReceiptImage(receipt, receiptPrefix)
            : null;

        BigDecimal totalAmount = calculateItemsTotal(pastryItems, loadedProducts)
            .add(calculateItemsTotal(baristaItems, loadedProducts));
        BigDecimal amountPaid = request.getAmountPaid();
        if ("CASH".equals(paymentMethod)) {
            if (amountPaid == null || amountPaid.compareTo(totalAmount) < 0) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Amount paid must be at least " + totalAmount
                );
            }
        } else {
            // For walk-in QR, amount is the total (receipt already validated/stored).
            if (amountPaid == null) {
                amountPaid = totalAmount;
            }
            if (amountPaid.compareTo(totalAmount) < 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount paid cannot be less than total amount.");
            }
        }

        String customerName = request.getCustomerName() != null
            ? request.getCustomerName().trim()
            : "";
        if (!baristaItems.isEmpty() && customerName.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Customer name is required for drinks."
            );
        }

        BigDecimal remainingPaid = amountPaid;
        List<OrderResponse> createdOrders = new ArrayList<>();

        if (!pastryItems.isEmpty()) {
            BigDecimal pastryTotal = calculateItemsTotal(pastryItems, loadedProducts);
            BigDecimal pastryPaid = remainingPaid.min(pastryTotal);
            remainingPaid = remainingPaid.subtract(pastryPaid);
            createdOrders.add(saveCounterSaleOrder(
                pastryItems, loadedProducts, "COMPLETED", now, staff1, "WALK-IN", pastryPaid, orderType, paymentMethod, receiptUrl, pastryOrderNumber
            ));
        }

        if (!baristaItems.isEmpty()) {
            createdOrders.add(saveCounterSaleOrder(
                baristaItems, loadedProducts, "PAID", now.plusSeconds(1), staff1, customerName, remainingPaid, orderType, paymentMethod, receiptUrl, drinkOrderNumber
            ));
        }

        return createdOrders;
    }

    private boolean requiresBarista(Product product) {
        String type = product.getCategory() != null
            ? product.getCategory().getCategoryType()
            : null;
        if (type != null && !type.isBlank()) {
            return !"PASTRY".equalsIgnoreCase(type.trim());
        }
        String category = product.getCategory() != null ? product.getCategory().getName() : "";
        String normalized = category.toLowerCase();
        return !normalized.contains("pastry")
            && !normalized.contains("pastries")
            && !normalized.contains("dessert");
    }

    private boolean orderRequiresBarista(Order order) {
        return order.getItems().stream()
            .anyMatch(item -> item.getProduct() != null && requiresBarista(item.getProduct()));
    }

    private BigDecimal calculateItemsTotal(
        List<OrderItemRequest> items,
        Map<Long, Product> loadedProducts
    ) {
        BigDecimal total = BigDecimal.ZERO;
        for (OrderItemRequest item : items) {
            Product product = loadedProducts.get(item.getProductId());
            BigDecimal unitPrice = resolveUnitPrice(
                product,
                normalizeSize(product, item.getSize()),
                item.getOptions()
            );
            total = total.add(unitPrice.multiply(BigDecimal.valueOf(item.getQuantity())));
        }
        return total;
    }

    private OrderResponse saveCounterSaleOrder(
        List<OrderItemRequest> items,
        Map<Long, Product> loadedProducts,
        String status,
        LocalDateTime now,
        String staff1,
        String customerName,
        BigDecimal paid,
        String orderType,
        String paymentMethod,
        String receiptImageUrl,
        String orderNumber
    ) {
        Order order = new Order();
        order.setOrderNumber(orderNumber != null && !orderNumber.isBlank() ? orderNumber : generateOrderNumber(now));
        order.setCustomerName(customerName);
        order.setCreatedAt(now);
        order.setStatus(status);
        order.setPaymentMethod(paymentMethod);
        order.setReceiptImageUrl(receiptImageUrl);
        order.setOrderType(orderType);
        order.setOrderSource("COUNTER_SALE");
        order.setStaff1(staff1);
        order.setPaidAt(now);
        if ("PAID".equals(status)) {
            order.setPrepareAfter(lunchHoldUntil(now));
        }
        if ("COMPLETED".equals(status)) {
            order.setCompletedAt(now);
        }

        BigDecimal total = addOrderItems(order, items, loadedProducts);
        order.setTotalAmount(total);
        order.setAmountPaid(paid);
        order.setChangeAmount(paid.subtract(total));
        return toResponse(orderRepository.save(order));
    }

    private boolean isStockTracked(Product product) {
        return product.getCategory() != null &&
            "PASTRY".equalsIgnoreCase(product.getCategory().getCategoryType());
    }

    private Map<Long, Product> validateAndReserveStock(List<OrderItemRequest> items) {
        if (items == null || items.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order must contain at least one item.");
        }
        Map<Long, Integer> totalQtyByProduct = new LinkedHashMap<>();
        for (OrderItemRequest itemReq : items) {
            if (itemReq.getProductId() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Each order item requires a productId.");
            }
            if (itemReq.getQuantity() == null || itemReq.getQuantity() <= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Item quantity must be greater than 0.");
            }
            totalQtyByProduct.merge(itemReq.getProductId(), itemReq.getQuantity(), Integer::sum);
        }

        Map<Long, Product> loadedProducts = new HashMap<>();
        for (Map.Entry<Long, Integer> entry : totalQtyByProduct.entrySet()) {
            Long productId = entry.getKey();
            int totalQty = entry.getValue();
            Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found: " + productId));
            if (Boolean.FALSE.equals(product.getActive())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product is inactive: " + product.getName());
            }
            if (isStockTracked(product)) {
                int stock = product.getStock() != null ? product.getStock() : 0;
                if (stock < totalQty) {
                    throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Insufficient stock for " + product.getName() + " (available: " + stock + ")"
                    );
                }
                product.setStock(stock - totalQty);
                loadedProducts.put(productId, productRepository.save(product));
            } else {
                loadedProducts.put(productId, product);
            }
        }
        return loadedProducts;
    }

    private BigDecimal addOrderItems(
        Order order,
        List<OrderItemRequest> items,
        Map<Long, Product> loadedProducts
    ) {
        BigDecimal totalAmount = BigDecimal.ZERO;
        for (OrderItemRequest itemReq : items) {
            Product product = loadedProducts.get(itemReq.getProductId());
            String normalizedSize = normalizeSize(product, itemReq.getSize());
            String cleanOptions = itemReq.getOptions() != null && !itemReq.getOptions().isBlank()
                ? itemReq.getOptions().trim()
                : null;
            BigDecimal unitPrice = resolveUnitPrice(product, normalizedSize, cleanOptions);
            BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(itemReq.getQuantity()));
            totalAmount = totalAmount.add(subtotal);

            OrderItem item = new OrderItem();
            item.setProduct(product);
            item.setProductName(product.getName());
            item.setSize(normalizedSize);
            item.setOptions(cleanOptions);
            item.setUnitPrice(unitPrice);
            item.setQuantity(itemReq.getQuantity());
            item.setSubtotal(subtotal);
            order.addItem(item);
        }
        return totalAmount;
    }

    @Transactional
    public OrderResponse payCash(Long id, CashPaymentRequest request) {
        Order order = findPendingPaymentOrder(id);
        BigDecimal amountPaid = request != null ? request.getAmountPaid() : null;
        if (amountPaid == null || amountPaid.compareTo(order.getTotalAmount()) < 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Amount paid must be at least " + order.getTotalAmount()
            );
        }

        order.setPaymentMethod("CASH");
        order.setAmountPaid(amountPaid);
        order.setChangeAmount(amountPaid.subtract(order.getTotalAmount()));
        LocalDateTime paidAt = businessNow();
        boolean requiresBarista = orderRequiresBarista(order);
        order.setStatus(requiresBarista ? "PAID" : "COMPLETED");
        order.setPaidAt(paidAt);
        if (requiresBarista) {
            order.setPrepareAfter(lunchHoldUntil(paidAt));
        } else {
            order.setCompletedAt(paidAt);
        }
        if (request != null && request.getStaff1() != null && !request.getStaff1().isBlank()) {
            String staff1 = request.getStaff1().trim();
            validateScheduledStaff(staff1);
            order.setStaff1(staff1);
        }
        return toResponse(orderRepository.save(order));
    }

    private String storeReceiptImage(MultipartFile receipt, String prefix) {
        if (receipt == null || receipt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Receipt photo is required for online payment.");
        }
        String extension = extractSafeImageExtension(receipt);
        String filename = prefix + "-" + UUID.randomUUID() + "." + extension;

        if (isSupabaseStorageConfigured()) {
            return uploadReceiptToSupabase(receipt, filename);
        }

        try {
            Files.createDirectories(receiptsDir);
            Path target = receiptsDir.resolve(filename).normalize();
            if (!target.startsWith(receiptsDir)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path.");
            }
            Files.copy(receipt.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to save receipt image.");
        }
        return "/uploads/receipts/" + filename;
    }

    private boolean isSupabaseStorageConfigured() {
        return supabaseUrl != null && !supabaseUrl.isBlank()
            && supabaseServiceKey != null && !supabaseServiceKey.isBlank()
            && supabaseStorageBucket != null && !supabaseStorageBucket.isBlank();
    }

    private String uploadReceiptToSupabase(MultipartFile receipt, String filename) {
        try {
            String objectPath = "receipts/" + filename;
            String encodedObjectPath = encodeStorageObjectPath(objectPath);
            URI uri = URI.create(supabaseUrl + "/storage/v1/object/" + supabaseStorageBucket + "/" + encodedObjectPath);

            String contentType = receipt.getContentType();
            if (contentType == null || contentType.isBlank()) {
                contentType = "application/octet-stream";
            }

            HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(30))
                .header("Authorization", "Bearer " + supabaseServiceKey)
                .header("apikey", supabaseServiceKey)
                .header("Content-Type", contentType)
                .header("x-upsert", "false")
                .POST(HttpRequest.BodyPublishers.ofByteArray(receipt.getBytes()))
                .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                return supabaseUrl + "/storage/v1/object/public/" + supabaseStorageBucket + "/" + encodedObjectPath;
            }
            throw new ResponseStatusException(
                HttpStatus.BAD_GATEWAY,
                "Failed to upload receipt image to storage (HTTP " + response.statusCode() + ")."
            );
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to upload receipt image to storage.");
        }
    }

    private String encodeStorageObjectPath(String objectPath) {
        StringBuilder encoded = new StringBuilder();
        for (String part : objectPath.split("/")) {
            if (encoded.length() > 0) {
                encoded.append('/');
            }
            encoded.append(java.net.URLEncoder.encode(part, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20"));
        }
        return encoded.toString();
    }

    private static String trimTrailingSlash(String value) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }

    @Transactional
    public OrderResponse payOnline(Long id, MultipartFile receipt, BigDecimal amountPaid, String staff1) {
        Order order = findPendingPaymentOrder(id);
        String receiptUrl = storeReceiptImage(receipt, "receipt-" + order.getOrderNumber());

        BigDecimal paid = amountPaid != null ? amountPaid : order.getTotalAmount();
        if (paid.compareTo(order.getTotalAmount()) < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount paid cannot be less than total amount.");
        }

        order.setPaymentMethod("ONLINE");
        order.setReceiptImageUrl(receiptUrl);
        order.setAmountPaid(paid);
        order.setChangeAmount(paid.subtract(order.getTotalAmount()));
        LocalDateTime paidAt = businessNow();
        boolean requiresBarista = orderRequiresBarista(order);
        order.setStatus(requiresBarista ? "PAID" : "COMPLETED");
        order.setPaidAt(paidAt);
        if (requiresBarista) {
            order.setPrepareAfter(lunchHoldUntil(paidAt));
        } else {
            order.setCompletedAt(paidAt);
        }
        if (staff1 != null && !staff1.isBlank()) {
            String trimmedName = staff1.trim();
            validateScheduledStaff(trimmedName);
            order.setStaff1(trimmedName);
        }
        return toResponse(orderRepository.save(order));
    }

    @Transactional
    public OrderResponse notifyOrder(Long id, String staff2) {
        Order order = findOrderOrThrow(id);
        if (!"PAID".equalsIgnoreCase(order.getStatus())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Only PAID orders can be marked ready."
            );
        }
        verifyNotHeldForPreparation(order);
        order.setStatus("READY");
        if (staff2 != null && !staff2.isBlank()) {
            order.setStaff2(staff2.trim());
        }
        return toResponse(orderRepository.save(order));
    }

    @Transactional
    public OrderResponse completeOrder(Long id, String staff2) {
        Order order = findOrderOrThrow(id);
        String status = order.getStatus();
        if (!"PAID".equalsIgnoreCase(status) && !"READY".equalsIgnoreCase(status)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Only PAID or READY orders can be marked as completed."
            );
        }
        verifyNotHeldForPreparation(order);
        order.setStatus("COMPLETED");
        order.setCompletedAt(businessNow());
        if (staff2 != null && !staff2.isBlank()) {
            order.setStaff2(staff2.trim());
        }
        return toResponse(orderRepository.save(order));
    }

    @Transactional
    public OrderResponse voidOrder(Long id) {
        Order order = findOrderOrThrow(id);
        if ("VOIDED".equalsIgnoreCase(order.getStatus()) || "EXPIRED".equalsIgnoreCase(order.getStatus())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Order is already " + order.getStatus().toLowerCase() + "."
            );
        }

        restoreStock(order);
        order.setStatus("VOIDED");
        return toResponse(orderRepository.save(order));
    }

    @Scheduled(fixedDelay = 30000)
    @Transactional
    public int expireStaleUnpaidOrders() {
        LocalDateTime cutoff = businessNow().minusMinutes(unpaidTimeoutMinutes);
        List<Order> staleOrders = orderRepository.findByStatusAndCreatedAtBefore("PENDING_PAYMENT", cutoff);
        for (Order order : staleOrders) {
            restoreStock(order);
            order.setStatus("EXPIRED");
        }
        if (!staleOrders.isEmpty()) {
            orderRepository.saveAll(staleOrders);
        }
        return staleOrders.size();
    }

    public SalesSummaryResponse getSalesSummary(LocalDate date) {
        return getSalesSummary(date, date);
    }

    public SalesSummaryResponse getSalesSummary(LocalDate startDate, LocalDate endDate) {
        LocalDate targetEnd = endDate != null
            ? endDate
            : (startDate != null ? startDate : businessToday());
        LocalDate targetStart = startDate != null ? startDate : targetEnd;
        if (targetStart.isAfter(targetEnd)) {
            LocalDate swapped = targetStart;
            targetStart = targetEnd;
            targetEnd = swapped;
        }
        LocalDateTime start = targetStart.atStartOfDay();
        LocalDateTime end = targetEnd.plusDays(1).atStartOfDay().minusNanos(1);

        List<Order> rangeOrders = orderRepository.findByCreatedAtBetween(start, end);

        int totalPaidOrders = 0;
        int completedOrders = 0;
        int awaitingBaristaOrders = 0;
        int pendingPaymentOrders = 0;
        int voidedOrExpiredOrders = 0;
        int cashOrdersCount = 0;
        int onlineOrdersCount = 0;
        BigDecimal cashSalesTotal = BigDecimal.ZERO;
        BigDecimal onlineSalesTotal = BigDecimal.ZERO;

        Map<String, int[]> itemQuantities = new HashMap<>();
        Map<String, BigDecimal> itemRevenues = new HashMap<>();

        for (Order order : rangeOrders) {
            String status = order.getStatus();
            if ("PENDING_PAYMENT".equalsIgnoreCase(status)) {
                pendingPaymentOrders++;
                continue;
            }
            if ("VOIDED".equalsIgnoreCase(status) || "EXPIRED".equalsIgnoreCase(status)) {
                voidedOrExpiredOrders++;
                continue;
            }
            if ("PAID".equalsIgnoreCase(status) || "READY".equalsIgnoreCase(status)
                    || "COMPLETED".equalsIgnoreCase(status)) {
                totalPaidOrders++;
                if ("COMPLETED".equalsIgnoreCase(status)) {
                    completedOrders++;
                } else if ("PAID".equalsIgnoreCase(status)) {
                    awaitingBaristaOrders++;
                }

                if ("ONLINE".equalsIgnoreCase(order.getPaymentMethod())) {
                    onlineOrdersCount++;
                    onlineSalesTotal = onlineSalesTotal.add(order.getTotalAmount());
                } else {
                    cashOrdersCount++;
                    cashSalesTotal = cashSalesTotal.add(order.getTotalAmount());
                }

                for (OrderItem item : order.getItems()) {
                    String label = item.getSize() != null
                        ? item.getProductName() + " (" + capitalize(item.getSize()) + ")"
                        : item.getProductName();
                    itemQuantities.computeIfAbsent(label, k -> new int[1])[0] += item.getQuantity();
                    itemRevenues.merge(label, item.getSubtotal(), BigDecimal::add);
                }
            }
        }

        List<SalesSummaryResponse.TopSellingItem> topItems = itemQuantities.entrySet().stream()
            .map(entry -> new SalesSummaryResponse.TopSellingItem(
                entry.getKey(),
                entry.getValue()[0],
                itemRevenues.getOrDefault(entry.getKey(), BigDecimal.ZERO)
            ))
            .sorted(Comparator.comparingInt(SalesSummaryResponse.TopSellingItem::getQuantitySold).reversed())
            .toList();

        SalesSummaryResponse summary = new SalesSummaryResponse();
        summary.setDate(targetEnd);
        summary.setTotalPaidOrders(totalPaidOrders);
        summary.setCompletedOrders(completedOrders);
        summary.setAwaitingBaristaOrders(awaitingBaristaOrders);
        summary.setPendingPaymentOrders(pendingPaymentOrders);
        summary.setVoidedOrExpiredOrders(voidedOrExpiredOrders);
        summary.setCashOrdersCount(cashOrdersCount);
        summary.setCashSalesTotal(cashSalesTotal);
        summary.setOnlineOrdersCount(onlineOrdersCount);
        summary.setOnlineSalesTotal(onlineSalesTotal);
        summary.setGrossSalesTotal(cashSalesTotal.add(onlineSalesTotal));
        summary.setTopItems(topItems);
        return summary;
    }

    private void restoreStock(Order order) {
        for (OrderItem item : order.getItems()) {
            Product product = item.getProduct();
            if (!isStockTracked(product)) continue;
            int stock = product.getStock() != null ? product.getStock() : 0;
            product.setStock(stock + item.getQuantity());
            productRepository.save(product);
        }
    }

    private String normalizeSize(Product product, String rawSize) {
        if (!Boolean.TRUE.equals(product.getCustomizable())
            || Boolean.FALSE.equals(product.getSizeOption())) {
            return null;
        }
        List<SizeOption> options = parseSizeOptions(product);
        if (!options.isEmpty()) {
            String requested = rawSize == null || rawSize.isBlank()
                ? options.get(0).name
                : rawSize.trim();
            for (SizeOption option : options) {
                if (option.name.equalsIgnoreCase(requested)) {
                    return option.name;
                }
            }
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Size must be one of: " + options.stream()
                    .map(option -> option.name)
                    .toList()
            );
        }
        if (rawSize == null || rawSize.isBlank()) {
            return "REGULAR";
        }
        String upper = rawSize.trim().toUpperCase();
        if (!"REGULAR".equals(upper) && !"MEDIUM".equals(upper) && !"LARGE".equals(upper)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Size must be REGULAR, MEDIUM, or LARGE.");
        }
        return upper;
    }

    private BigDecimal resolveTemperaturePrice(Product product, String options) {
        BigDecimal base = product.getPrice();
        if (options == null || options.isBlank()) {
            return base;
        }
        String temperature = "";
        for (String part : options.split("[•,]")) {
            String token = part.trim().toLowerCase();
            if ("hot".equals(token) || "iced".equals(token)) {
                temperature = token;
                break;
            }
        }
        if ("iced".equals(temperature) && product.getIcedPrice() != null) {
            return product.getIcedPrice();
        }
        if ("hot".equals(temperature) && product.getHotPrice() != null) {
            return product.getHotPrice();
        }
        return base;
    }

    private BigDecimal resolveUnitPrice(Product product, String size, String options) {
        BigDecimal base = resolveTemperaturePrice(product, options);
        if (!Boolean.TRUE.equals(product.getCustomizable()) || size == null) {
            return base;
        }
        SizeOption option = findSizeOption(product, size);
        if (option != null) {
            BigDecimal amount;
            try {
                amount = option.amount.isBlank()
                    ? BigDecimal.ZERO
                    : new BigDecimal(option.amount);
            } catch (NumberFormatException ex) {
                amount = BigDecimal.ZERO;
            }
            if ("BASE".equals(option.mode)) {
                return option.amount.isBlank() ? base : amount;
            }
            return base.add(amount);
        }
        if ("REGULAR".equals(size)) {
            return base;
        }
        if ("MEDIUM".equals(size)) {
            BigDecimal addon = product.getMediumAddon() != null ? product.getMediumAddon() : BigDecimal.valueOf(15);
            return base.add(addon);
        }
        if ("LARGE".equals(size)) {
            BigDecimal addon = product.getLargeAddon() != null ? product.getLargeAddon() : BigDecimal.valueOf(30);
            return base.add(addon);
        }
        return base;
    }

    private List<SizeOption> parseSizeOptions(Product product) {
        String raw = product.getSizeOptionsJson();
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        Matcher objects = SIZE_OPTION_OBJECT.matcher(raw);
        List<SizeOption> options = new ArrayList<>();
        while (objects.find()) {
            String object = objects.group();
            Matcher name = SIZE_OPTION_NAME.matcher(object);
            if (!name.find()) continue;
            String parsedName = unescapeJson(name.group(1)).trim();
            if (parsedName.isBlank()) continue;
            Matcher mode = SIZE_OPTION_MODE.matcher(object);
            String parsedMode = mode.find()
                ? unescapeJson(mode.group(1)).trim().toUpperCase()
                : "ADDON";
            Matcher amount = SIZE_OPTION_AMOUNT.matcher(object);
            String parsedAmount = "";
            if (amount.find()) {
                parsedAmount = amount.group(1) != null
                    ? unescapeJson(amount.group(1)).trim()
                    : "";
            }
            options.add(new SizeOption(parsedName, parsedMode, parsedAmount));
        }
        return options;
    }

    private SizeOption findSizeOption(Product product, String size) {
        for (SizeOption option : parseSizeOptions(product)) {
            if (option.name.equalsIgnoreCase(size == null ? "" : size.trim())) {
                return option;
            }
        }
        return null;
    }

    private String unescapeJson(String value) {
        if (value == null) return "";
        return value
            .replace("\\\"", "\"")
            .replace("\\\\", "\\")
            .replace("\\n", "\n")
            .replace("\\r", "\r")
            .replace("\\t", "\t");
    }

    private static class SizeOption {
        private final String name;
        private final String mode;
        private final String amount;

        private SizeOption(String name, String mode, String amount) {
            this.name = name;
            this.mode = mode;
            this.amount = amount;
        }
    }

    private String capitalize(String value) {
        if (value == null || value.isEmpty()) return "";
        String lower = value.toLowerCase();
        return Character.toUpperCase(lower.charAt(0)) + lower.substring(1);
    }

    private LocalDateTime lunchHoldUntil(LocalDateTime time) {
        LocalTime localTime = time.toLocalTime();
        if (!localTime.isBefore(LUNCH_START) && localTime.isBefore(LUNCH_END)) {
            return time.toLocalDate().atTime(LUNCH_END);
        }
        return null;
    }

    private void validateScheduledStaff(String staffName) {
        if (!staffShiftRepository.existsByStaffNameIgnoreCase(staffName)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Name must match a staff member."
            );
        }
    }

    private void verifyNotHeldForPreparation(Order order) {
        if (order.getPrepareAfter() != null
            && businessNow().isBefore(order.getPrepareAfter())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "This order is held until 1:00 PM during lunch break."
            );
        }
    }

    private Order findOrderOrThrow(Long id) {
        return orderRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + id));
    }

    private Order findPendingPaymentOrder(Long id) {
        Order order = findOrderOrThrow(id);
        if (!"PENDING_PAYMENT".equalsIgnoreCase(order.getStatus())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Order is not awaiting payment (current status: " + order.getStatus() + ")."
            );
        }
        return order;
    }

    private String extractSafeImageExtension(MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType == null || !contentType.toLowerCase().startsWith("image/")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Uploaded file must be an image.");
        }
        String originalName = file.getOriginalFilename();
        if (originalName != null && originalName.contains(".")) {
            String ext = originalName.substring(originalName.lastIndexOf('.') + 1).toLowerCase();
            if (ALLOWED_EXTENSIONS.contains(ext)) {
                return ext;
            }
        }
        return "jpg";
    }

    private String generateOrderNumber(LocalDateTime now) {
        return "O" + ORDER_NUM_TIME.format(now);
    }

    public OrderResponse toResponse(Order order) {
        List<OrderItemResponse> itemResponses = order.getItems().stream()
            .map(item -> new OrderItemResponse(
                item.getId(),
                item.getProduct().getId(),
                item.getProductName(),
                item.getSize(),
                item.getOptions(),
                item.getUnitPrice(),
                item.getQuantity(),
                item.getSubtotal()
            ))
            .toList();

        return new OrderResponse(
            order.getId(),
            order.getOrderNumber(),
            order.getCustomerName(),
            order.getCreatedAt(),
            order.getPaidAt(),
            order.getPrepareAfter(),
            order.getCompletedAt(),
            order.getStaff1(),
            order.getStaff2(),
            order.getTotalAmount(),
            order.getAmountPaid(),
            order.getChangeAmount(),
            order.getPaymentMethod(),
            order.getOrderType(),
            order.getOrderSource(),
            order.getReceiptImageUrl(),
            order.getStatus(),
            itemResponses
        );
    }
}


