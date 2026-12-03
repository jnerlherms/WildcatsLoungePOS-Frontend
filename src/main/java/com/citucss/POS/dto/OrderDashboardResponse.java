package com.citucss.POS.dto;

import java.math.BigDecimal;

public class OrderDashboardResponse {
    private long awaitingPayment;
    private long inBaristaQueue;
    private long completedToday;
    private BigDecimal collectedSalesToday;

    public OrderDashboardResponse() {
    }

    public OrderDashboardResponse(long awaitingPayment, long inBaristaQueue, long completedToday, BigDecimal collectedSalesToday) {
        this.awaitingPayment = awaitingPayment;
        this.inBaristaQueue = inBaristaQueue;
        this.completedToday = completedToday;
        this.collectedSalesToday = collectedSalesToday;
    }

    public long getAwaitingPayment() { return awaitingPayment; }
    public void setAwaitingPayment(long awaitingPayment) { this.awaitingPayment = awaitingPayment; }
    public long getInBaristaQueue() { return inBaristaQueue; }
    public void setInBaristaQueue(long inBaristaQueue) { this.inBaristaQueue = inBaristaQueue; }
    public long getCompletedToday() { return completedToday; }
    public void setCompletedToday(long completedToday) { this.completedToday = completedToday; }
    public BigDecimal getCollectedSalesToday() { return collectedSalesToday; }
    public void setCollectedSalesToday(BigDecimal collectedSalesToday) { this.collectedSalesToday = collectedSalesToday; }
}
