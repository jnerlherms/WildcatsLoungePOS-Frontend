package com.citucss.POS.dto;

public class StaffPreferenceRequest {
    private boolean quickCash = true;
    private boolean categoryDividers = false;
    private String categoryOrder = "manager";
    private String gridAlign = "left";
    private boolean soundEnabled = true;
    private boolean compactView = false;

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
