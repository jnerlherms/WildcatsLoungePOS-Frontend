package com.citucss.POS.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "products")
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, length = 64)
    private String sku;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price;

    @Column(nullable = false)
    private Integer stock;

    @Column(nullable = false)
    private Boolean active = true;

    @Column(nullable = false)
    private Boolean customizable = false;

    @Column(name = "size_option")
    private Boolean sizeOption = true;

    @Column(name = "temperature_option")
    private Boolean temperatureOption = true;

    @Column(name = "sweetness_option")
    private Boolean sweetnessOption = true;

    @Column(name = "size_options_json", length = 2000)
    private String sizeOptionsJson;

    @Column(name = "temperature_options_json", length = 500)
    private String temperatureOptionsJson;

    @Column(name = "sweetness_options_json", length = 1000)
    private String sweetnessOptionsJson;

    @Column(name = "medium_addon", precision = 10, scale = 2)
    private BigDecimal mediumAddon = BigDecimal.valueOf(15);

    @Column(name = "large_addon", precision = 10, scale = 2)
    private BigDecimal largeAddon = BigDecimal.valueOf(30);

    @Column(name = "hot_price", precision = 10, scale = 2)
    private BigDecimal hotPrice;

    @Column(name = "iced_price", precision = 10, scale = 2)
    private BigDecimal icedPrice;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "category_id")
    private Category category;

    public Product() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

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

    public Category getCategory() {
        return category;
    }

    public void setCategory(Category category) {
        this.category = category;
    }
}
