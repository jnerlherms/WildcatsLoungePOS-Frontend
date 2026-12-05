package com.citucss.POS.dto;

import java.math.BigDecimal;

public class CashPaymentRequest {
    private BigDecimal amountPaid;
    private String staff1;

    public BigDecimal getAmountPaid() {
        return amountPaid;
    }

    public void setAmountPaid(BigDecimal amountPaid) {
        this.amountPaid = amountPaid;
    }

    public String getStaff1() {
        return staff1;
    }

    public void setStaff1(String staff1) {
        this.staff1 = staff1;
    }
}
