package com.citucss.POS.dto;

import java.math.BigDecimal;

public class CashPaymentRequest {
    private BigDecimal amountPaid;
    private String cashierName;

    public BigDecimal getAmountPaid() {
        return amountPaid;
    }

    public void setAmountPaid(BigDecimal amountPaid) {
        this.amountPaid = amountPaid;
    }

    public String getCashierName() {
        return cashierName;
    }

    public void setCashierName(String cashierName) {
        this.cashierName = cashierName;
    }
}
