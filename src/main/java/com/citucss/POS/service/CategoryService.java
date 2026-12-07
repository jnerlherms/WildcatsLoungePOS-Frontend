package com.citucss.POS.service;

import com.citucss.POS.entity.Category;
import com.citucss.POS.entity.Product;
import com.citucss.POS.repository.CategoryRepository;
import com.citucss.POS.repository.ProductRepository;
import java.util.List;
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

    public List<Category> getAllCategories() {
        return categoryRepository.findAll();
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
        category.setCategoryType(normalizeType(category.getCategoryType()));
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
        existing.setCategoryType(normalizeType(updated.getCategoryType()));
        return categoryRepository.save(existing);
    }

    @Transactional
    public void deleteCategory(Long id) {
        Category existing = getCategoryById(id);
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
