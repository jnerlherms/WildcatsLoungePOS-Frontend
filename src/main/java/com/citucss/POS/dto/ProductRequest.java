package com.citucss.POS.dto;

import java.math.BigDecimal;

public class ProductRequest {
    private String sku;
    private String name;
    private BigDecimal price;
    private Integer stock;
    private Boolean active;
    private Boolean customizable;
    private Boolean sizeOption;
    private Boolean temperatureOption;
    private Boolean sweetnessOption;
    private String sizeOptionsJson;
    private String temperatureOptionsJson;
    private String sweetnessOptionsJson;
    private BigDecimal mediumAddon;
    private BigDecimal largeAddon;
    private BigDecimal hotPrice;
    private BigDecimal icedPrice;
    private Long categoryId;
    private Boolean addon;

    public String getSku() {
        return sku;
    }

    public void setSku(String sku) {
        this.sku = sku;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public void setPrice(BigDecimal price) {
        this.price = price;
    }

    public Integer getStock() {
        return stock;
    }

    public void setStock(Integer stock) {
        this.stock = stock;
    }

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }

    public Boolean getCustomizable() {
        return customizable;
    }

    public void setCustomizable(Boolean customizable) {
        this.customizable = customizable;
    }

    public Boolean getSizeOption() {
        return sizeOption;
    }

    public void setSizeOption(Boolean sizeOption) {
        this.sizeOption = sizeOption;
    }

    public Boolean getTemperatureOption() {
        return temperatureOption;
    }

    public void setTemperatureOption(Boolean temperatureOption) {
        this.temperatureOption = temperatureOption;
    }

    public Boolean getSweetnessOption() {
        return sweetnessOption;
    }

    public void setSweetnessOption(Boolean sweetnessOption) {
        this.sweetnessOption = sweetnessOption;
    }

    public String getSizeOptionsJson() {
        return sizeOptionsJson;
    }

    public void setSizeOptionsJson(String sizeOptionsJson) {
        this.sizeOptionsJson = sizeOptionsJson;
    }

    public String getTemperatureOptionsJson() {
        return temperatureOptionsJson;
    }

    public void setTemperatureOptionsJson(String temperatureOptionsJson) {
        this.temperatureOptionsJson = temperatureOptionsJson;
    }

    public String getSweetnessOptionsJson() {
        return sweetnessOptionsJson;
    }

    public void setSweetnessOptionsJson(String sweetnessOptionsJson) {
        this.sweetnessOptionsJson = sweetnessOptionsJson;
    }

    public BigDecimal getMediumAddon() {
        return mediumAddon;
    }

    public void setMediumAddon(BigDecimal mediumAddon) {
        this.mediumAddon = mediumAddon;
    }

    public BigDecimal getLargeAddon() {
        return largeAddon;
    }

    public void setLargeAddon(BigDecimal largeAddon) {
        this.largeAddon = largeAddon;
    }

    public BigDecimal getHotPrice() {
        return hotPrice;
    }

    public void setHotPrice(BigDecimal hotPrice) {
        this.hotPrice = hotPrice;
    }

    public BigDecimal getIcedPrice() {
        return icedPrice;
    }

    public void setIcedPrice(BigDecimal icedPrice) {
        this.icedPrice = icedPrice;
    }

    public Long getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(Long categoryId) {
        this.categoryId = categoryId;
    }

    public Boolean getAddon() {
        return addon;
    }

    public void setAddon(Boolean addon) {
        this.addon = addon;
    }
}
