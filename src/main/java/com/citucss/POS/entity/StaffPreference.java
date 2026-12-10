package com.citucss.POS.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Per-staff preference record. Keyed by the owning staff user id so settings
 * follow the account across devices instead of staying on one browser.
 */
@Entity
@Table(name = "staff_preferences")
public class StaffPreference {

    @Id
    @Column(name = "staff_user_id")
    private Long staffUserId;

    @Column(name = "quick_cash", nullable = false)
    private boolean quickCash = true;

    @Column(name = "category_dividers", nullable = false)
    private boolean categoryDividers = false;

    @Column(name = "category_order", nullable = false, length = 20)
    private String categoryOrder = "manager";

    @Column(name = "grid_align", nullable = false, length = 10)
    private String gridAlign = "left";

    @Column(name = "sound_enabled", nullable = false)
    private boolean soundEnabled = true;

    @Column(name = "compact_view", nullable = false)
    private boolean compactView = false;

    public Long getStaffUserId() { return staffUserId; }
    public void setStaffUserId(Long staffUserId) { this.staffUserId = staffUserId; }
    public boolean isQuickCash() { return quickCash; }
    public void setQuickCash(boolean quickCash) { this.quickCash = quickCash; }
    public boolean isCategoryDividers() { return categoryDividers; }
    public void setCategoryDividers(boolean categoryDividers) { this.categoryDividers = categoryDividers; }
    public String getCategoryOrder() { return categoryOrder; }
    public void setCategoryOrder(String categoryOrder) { this.categoryOrder = categoryOrder; }
    public String getGridAlign() { return gridAlign; }
    public void setGridAlign(String gridAlign) { this.gridAlign = gridAlign; }
    public boolean isSoundEnabled() { return soundEnabled; }
    public void setSoundEnabled(boolean soundEnabled) { this.soundEnabled = soundEnabled; }
    public boolean isCompactView() { return compactView; }
    public void setCompactView(boolean compactView) { this.compactView = compactView; }
}
