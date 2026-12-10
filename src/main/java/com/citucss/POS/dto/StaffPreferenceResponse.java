package com.citucss.POS.dto;

public class StaffPreferenceResponse {
    private boolean quickCash;
    private boolean categoryDividers;
    private String categoryOrder;
    private String gridAlign;
    private boolean soundEnabled;
    private boolean compactView;

    public StaffPreferenceResponse() {}

    public StaffPreferenceResponse(
        boolean quickCash,
        boolean categoryDividers,
        String categoryOrder,
        String gridAlign,
        boolean soundEnabled,
        boolean compactView
    ) {
        this.quickCash = quickCash;
        this.categoryDividers = categoryDividers;
        this.categoryOrder = categoryOrder;
        this.gridAlign = gridAlign;
        this.soundEnabled = soundEnabled;
        this.compactView = compactView;
    }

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
