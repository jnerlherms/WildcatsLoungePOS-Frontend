package com.citucss.POS.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public class SalesSummaryResponse {
    private LocalDate date;
    private int totalPaidOrders;
    private int completedOrders;
    private int awaitingBaristaOrders;
    private int pendingPaymentOrders;
    private int voidedOrExpiredOrders;
    private int cashOrdersCount;
    private BigDecimal cashSalesTotal;
    private int onlineOrdersCount;
    private BigDecimal onlineSalesTotal;
    private BigDecimal grossSalesTotal;
    private List<TopSellingItem> topItems;

    public static class TopSellingItem {
        private String productName;
        private int quantitySold;
        private BigDecimal revenue;

        public TopSellingItem(String productName, int quantitySold, BigDecimal revenue) {
            this.productName = productName;
            this.quantitySold = quantitySold;
            this.revenue = revenue;
        }

        public String getProductName() {
            return productName;
        }

        public int getQuantitySold() {
            return quantitySold;
        }

        public BigDecimal getRevenue() {
            return revenue;
        }
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public int getTotalPaidOrders() {
        return totalPaidOrders;
    }

    public void setTotalPaidOrders(int totalPaidOrders) {
        this.totalPaidOrders = totalPaidOrders;
    }

    public int getCompletedOrders() {
        return completedOrders;
    }

    public void setCompletedOrders(int completedOrders) {
        this.completedOrders = completedOrders;
    }

    public int getAwaitingBaristaOrders() {
        return awaitingBaristaOrders;
    }

    public void setAwaitingBaristaOrders(int awaitingBaristaOrders) {
        this.awaitingBaristaOrders = awaitingBaristaOrders;
    }

    public int getPendingPaymentOrders() {
        return pendingPaymentOrders;
    }

    public void setPendingPaymentOrders(int pendingPaymentOrders) {
        this.pendingPaymentOrders = pendingPaymentOrders;
    }

    public int getVoidedOrExpiredOrders() {
        return voidedOrExpiredOrders;
    }

    public void setVoidedOrExpiredOrders(int voidedOrExpiredOrders) {
        this.voidedOrExpiredOrders = voidedOrExpiredOrders;
    }

    public int getCashOrdersCount() {
        return cashOrdersCount;
    }

    public void setCashOrdersCount(int cashOrdersCount) {
        this.cashOrdersCount = cashOrdersCount;
    }

    public BigDecimal getCashSalesTotal() {
        return cashSalesTotal;
    }

    public void setCashSalesTotal(BigDecimal cashSalesTotal) {
        this.cashSalesTotal = cashSalesTotal;
    }

    public int getOnlineOrdersCount() {
        return onlineOrdersCount;
    }

    public void setOnlineOrdersCount(int onlineOrdersCount) {
        this.onlineOrdersCount = onlineOrdersCount;
    }

    public BigDecimal getOnlineSalesTotal() {
        return onlineSalesTotal;
    }

    public void setOnlineSalesTotal(BigDecimal onlineSalesTotal) {
        this.onlineSalesTotal = onlineSalesTotal;
    }

    public BigDecimal getGrossSalesTotal() {
        return grossSalesTotal;
    }

    public void setGrossSalesTotal(BigDecimal grossSalesTotal) {
        this.grossSalesTotal = grossSalesTotal;
    }

    public List<TopSellingItem> getTopItems() {
        return topItems;
    }

    public void setTopItems(List<TopSellingItem> topItems) {
        this.topItems = topItems;
    }
}
