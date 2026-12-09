package com.citucss.POS.service;

import com.citucss.POS.dto.ProductRequest;
import com.citucss.POS.entity.Category;
import com.citucss.POS.entity.Product;
import com.citucss.POS.repository.CategoryRepository;
import com.citucss.POS.repository.OrderItemRepository;
import com.citucss.POS.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final OrderItemRepository orderItemRepository;

    public ProductService(
        ProductRepository productRepository,
        CategoryRepository categoryRepository,
        OrderItemRepository orderItemRepository
    ) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
        this.orderItemRepository = orderItemRepository;
    }

    private static final Comparator<Product> PRODUCT_ORDER = Comparator
        .comparing(
            (Product product) -> product.getCategory() == null
                ? null
                : product.getCategory().getSortOrder(),
            Comparator.nullsLast(Integer::compareTo)
        )
        .thenComparing(
            product -> product.getCategory() == null ? "" : product.getCategory().getName(),
            String.CASE_INSENSITIVE_ORDER
        )
        .thenComparing(Product::getName, String.CASE_INSENSITIVE_ORDER);

    public List<Product> getAllProducts(String search, Long categoryId) {
        if (search != null && !search.isBlank()) {
            String query = search.trim();
            List<Product> matched = productRepository
                .findByNameContainingIgnoreCaseOrSkuContainingIgnoreCaseOrderByNameAsc(query, query);
            if (categoryId != null) {
                return matched.stream()
                    .filter(p -> p.getCategory() != null && categoryId.equals(p.getCategory().getId()))
                    .sorted(PRODUCT_ORDER)
                    .toList();
            }
            return matched.stream().sorted(PRODUCT_ORDER).toList();
        }
        if (categoryId != null) {
            return productRepository.findByCategoryIdOrderByNameAsc(categoryId).stream()
                .sorted(PRODUCT_ORDER)
                .toList();
        }
        return productRepository.findAll().stream()
            .sorted(PRODUCT_ORDER)
            .toList();
    }

    public Product getProductById(Long id) {
        return productRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found: " + id));
    }

    @Transactional
    public Product createProduct(ProductRequest request) {
        Product product = new Product();
        applyRequest(product, request, null);
        Product saved = productRepository.save(product);
        productRepository.flush();
        cleanupEmptyAddonCategories();
        return saved;
    }

    @Transactional
    public Product updateProduct(Long id, ProductRequest request) {
        Product existing = getProductById(id);
        applyRequest(existing, request, id);
        Product saved = productRepository.save(existing);
        productRepository.flush();
        cleanupEmptyAddonCategories();
        return saved;
    }

    @Transactional
    public void deleteProduct(Long id) {
        Product existing = getProductById(id);
        if (orderItemRepository.existsByProductId(id)) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Cannot delete product with existing order history. Set it to inactive instead."
            );
        }
        productRepository.delete(existing);
        productRepository.flush();
        cleanupEmptyAddonCategories();
    }

    private Category getOrCreateAddonCategory() {
        List<Category> categories = categoryRepository.findAll();
        for (Category category : categories) {
            if ("ADDON".equalsIgnoreCase(category.getCategoryType())) {
                return category;
            }
        }
        Category addon = new Category();
        addon.setName("Add-ons");
        addon.setCategoryType("ADDON");
        int nextOrder = categories.stream()
            .map(Category::getSortOrder)
            .filter(order -> order != null)
            .max(Integer::compareTo)
            .orElse(-1) + 1;
        addon.setSortOrder(nextOrder);
        return categoryRepository.save(addon);
    }

    private void cleanupEmptyAddonCategories() {
        for (Category category : categoryRepository.findAll()) {
            if (
                "ADDON".equalsIgnoreCase(category.getCategoryType()) &&
                productRepository.findByCategoryIdOrderByNameAsc(category.getId()).isEmpty()
            ) {
                categoryRepository.delete(category);
            }
        }
    }

    private void applyRequest(Product product, ProductRequest request, Long currentId) {
        if (request.getName() == null || request.getName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product name is required.");
        }
        if (request.getPrice() == null || request.getPrice().compareTo(BigDecimal.ZERO) < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product price must be 0 or greater.");
        }

        String sku = request.getSku() != null && !request.getSku().isBlank() ? request.getSku().trim() : null;
        if (sku != null) {
            productRepository.findBySkuIgnoreCase(sku).ifPresent(other -> {
                if (currentId == null || !other.getId().equals(currentId)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "SKU already exists: " + sku);
                }
            });
        }

        Category category = null;
        if (Boolean.TRUE.equals(request.getAddon())) {
            category = getOrCreateAddonCategory();
        } else if (request.getCategoryId() != null) {
            category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Category not found: " + request.getCategoryId()
                ));
        }

        product.setSku(sku);
        product.setName(request.getName().trim());
        product.setPrice(request.getPrice());
        String categoryType = category != null && category.getCategoryType() != null
            ? category.getCategoryType().toUpperCase()
            : "DRINK";
        if ("PASTRY".equals(categoryType)) {
            if (request.getStock() == null || request.getStock() < 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product stock must be 0 or greater.");
            }
            product.setStock(request.getStock());
        } else {
            product.setStock(999999);
        }
        product.setActive(request.getActive() != null ? request.getActive() : Boolean.TRUE);
        boolean customizable = Boolean.TRUE.equals(request.getCustomizable());
        product.setCustomizable(customizable);
        product.setSizeOption(customizable && !Boolean.FALSE.equals(request.getSizeOption()));
        // Temperature is independent from size/sweetness drink options.
        product.setTemperatureOption(!Boolean.FALSE.equals(request.getTemperatureOption()));
        product.setSweetnessOption(
            customizable && !Boolean.FALSE.equals(request.getSweetnessOption())
        );
        product.setSizeOptionsJson(
            customizable &&
                !Boolean.FALSE.equals(request.getSizeOption()) &&
                request.getSizeOptionsJson() != null &&
                !request.getSizeOptionsJson().isBlank()
                ? request.getSizeOptionsJson().trim()
                : "[]"
        );
        product.setTemperatureOptionsJson(
            !Boolean.FALSE.equals(request.getTemperatureOption()) &&
                request.getTemperatureOptionsJson() != null &&
                !request.getTemperatureOptionsJson().isBlank()
                ? request.getTemperatureOptionsJson().trim()
                : "[]"
        );
        product.setSweetnessOptionsJson(
            customizable &&
                !Boolean.FALSE.equals(request.getSweetnessOption()) &&
                request.getSweetnessOptionsJson() != null &&
                !request.getSweetnessOptionsJson().isBlank()
                ? request.getSweetnessOptionsJson().trim()
                : "[]"
        );
        product.setMediumAddon(
            request.getMediumAddon() != null && request.getMediumAddon().compareTo(BigDecimal.ZERO) >= 0
                ? request.getMediumAddon()
                : BigDecimal.valueOf(15)
        );
        product.setLargeAddon(
            request.getLargeAddon() != null && request.getLargeAddon().compareTo(BigDecimal.ZERO) >= 0
                ? request.getLargeAddon()
                : BigDecimal.valueOf(30)
        );
        product.setHotPrice(
            request.getHotPrice() != null && request.getHotPrice().compareTo(BigDecimal.ZERO) >= 0
                ? request.getHotPrice()
                : null
        );
        product.setIcedPrice(
            request.getIcedPrice() != null && request.getIcedPrice().compareTo(BigDecimal.ZERO) >= 0
                ? request.getIcedPrice()
                : null
        );
        product.setCategory(category);
    }
}
