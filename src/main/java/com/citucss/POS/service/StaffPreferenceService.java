package com.citucss.POS.service;

import com.citucss.POS.dto.StaffPreferenceRequest;
import com.citucss.POS.dto.StaffPreferenceResponse;
import com.citucss.POS.entity.StaffPreference;
import com.citucss.POS.repository.StaffPreferenceRepository;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffPreferenceService {

    private static final Set<String> CATEGORY_ORDER_TYPES = Set.of("DRINK", "PASTRY", "ADDON");

    private final StaffPreferenceRepository staffPreferenceRepository;

    public StaffPreferenceService(StaffPreferenceRepository staffPreferenceRepository) {
        this.staffPreferenceRepository = staffPreferenceRepository;
    }

    @Transactional(readOnly = true)
    public StaffPreferenceResponse get(Long staffUserId) {
        StaffPreference preference = staffPreferenceRepository.findById(staffUserId)
            .orElseGet(() -> defaults(staffUserId));
        return toResponse(preference);
    }

    @Transactional
    public StaffPreferenceResponse update(Long staffUserId, StaffPreferenceRequest request) {
        StaffPreference preference = staffPreferenceRepository.findById(staffUserId)
            .orElseGet(() -> defaults(staffUserId));
        if (request != null) {
            preference.setQuickCash(request.isQuickCash());
            preference.setCategoryDividers(request.isCategoryDividers());
            preference.setCategoryOrder(normalizeCategoryOrder(request.getCategoryOrder()));
            preference.setGridAlign(normalizeGridAlign(request.getGridAlign()));
            preference.setSoundEnabled(request.isSoundEnabled());
            preference.setCompactView(request.isCompactView());
        }
        return toResponse(staffPreferenceRepository.save(preference));
    }

    private StaffPreference defaults(Long staffUserId) {
        StaffPreference preference = new StaffPreference();
        preference.setStaffUserId(staffUserId);
        return preference;
    }

    private String normalizeCategoryOrder(String value) {
        if (value == null) {
            return "manager";
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty() || "manager".equalsIgnoreCase(trimmed)) {
            return "manager";
        }
        String upper = trimmed.toUpperCase(Locale.ROOT);
        return CATEGORY_ORDER_TYPES.contains(upper) ? upper : "manager";
    }

    private String normalizeGridAlign(String value) {
        return value != null && "right".equalsIgnoreCase(value.trim()) ? "right" : "left";
    }

    private StaffPreferenceResponse toResponse(StaffPreference preference) {
        return new StaffPreferenceResponse(
            preference.isQuickCash(),
            preference.isCategoryDividers(),
            preference.getCategoryOrder(),
            preference.getGridAlign(),
            preference.isSoundEnabled(),
            preference.isCompactView()
        );
    }
}
