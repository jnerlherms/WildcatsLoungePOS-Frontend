package com.citucss.POS.service;

import com.citucss.POS.entity.Category;
import com.citucss.POS.entity.Product;
import com.citucss.POS.repository.CategoryRepository;
import com.citucss.POS.repository.ProductRepository;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;

    public CategoryService(CategoryRepository categoryRepository, ProductRepository productRepository) {
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
    }

    private static final Comparator<Category> CATEGORY_ORDER = Comparator
        .comparing(Category::getSortOrder, Comparator.nullsLast(Integer::compareTo))
        .thenComparing(Category::getName, String.CASE_INSENSITIVE_ORDER);

    public List<Category> getAllCategories() {
        return categoryRepository.findAll().stream()
            .sorted(CATEGORY_ORDER)
            .toList();
    }

    public Category getCategoryById(Long id) {
        return categoryRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found: " + id));
    }

    public Category createCategory(Category category) {
        String name = normalizeName(category.getName());
        categoryRepository.findByNameIgnoreCase(name).ifPresent(existing -> {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Category already exists: " + name);
        });
        category.setName(name);
        String type = normalizeType(category.getCategoryType());
        if ("ADDON".equals(type)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "The Add-on category is created automatically when you add an add-on product."
            );
        }
        category.setCategoryType(type);
        int nextOrder = categoryRepository.findAll().stream()
            .map(Category::getSortOrder)
            .filter(order -> order != null)
            .max(Integer::compareTo)
            .orElse(-1) + 1;
        category.setSortOrder(nextOrder);
        return categoryRepository.save(category);
    }

    public Category updateCategory(Long id, Category updated) {
        Category existing = getCategoryById(id);
        String name = normalizeName(updated.getName());
        categoryRepository.findByNameIgnoreCase(name).ifPresent(other -> {
            if (!other.getId().equals(id)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Category already exists: " + name);
            }
        });
        existing.setName(name);
        existing.setDescription(updated.getDescription());
        if ("ADDON".equalsIgnoreCase(existing.getCategoryType())) {
            existing.setCategoryType("ADDON");
        } else {
            String type = normalizeType(updated.getCategoryType());
            if ("ADDON".equals(type)) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The Add-on category is created automatically when you add an add-on product."
                );
            }
            existing.setCategoryType(type);
        }
        return categoryRepository.save(existing);
    }

    @Transactional
    public List<Category> reorderCategories(List<Long> categoryIds) {
        List<Category> categories = categoryRepository.findAll();
        Map<Long, Category> byId = new HashMap<>();
        for (Category category : categories) {
            byId.put(category.getId(), category);
        }
        int position = 0;
        if (categoryIds != null) {
            for (Long id : categoryIds) {
                Category category = byId.remove(id);
                if (category != null) {
                    category.setSortOrder(position++);
                }
            }
        }
        for (Category category : categories) {
            if (byId.containsKey(category.getId())) {
                category.setSortOrder(position++);
            }
        }
        categoryRepository.saveAll(categories);
        return categories.stream().sorted(CATEGORY_ORDER).toList();
    }

    @Transactional
    public void deleteCategory(Long id) {
        Category existing = getCategoryById(id);
        if ("ADDON".equalsIgnoreCase(existing.getCategoryType())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "The Add-on category is managed automatically and is removed when the last add-on is deleted."
            );
        }
        // Unlink products before deleting so foreign key constraints do not fail
        List<Product> linkedProducts = productRepository.findByCategoryIdOrderByNameAsc(id);
        for (Product product : linkedProducts) {
            product.setCategory(null);
        }
        productRepository.saveAll(linkedProducts);
        categoryRepository.delete(existing);
    }

    private String normalizeName(String name) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category name is required.");
        }
        return name.trim();
    }

    private String normalizeType(String type) {
        String value = type == null || type.isBlank() ? "DRINK" : type.trim().toUpperCase();
        if (!"DRINK".equals(value) && !"PASTRY".equals(value) && !"ADDON".equals(value)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Category type must be DRINK, PASTRY, or ADDON."
            );
        }
        return value;
    }
}
