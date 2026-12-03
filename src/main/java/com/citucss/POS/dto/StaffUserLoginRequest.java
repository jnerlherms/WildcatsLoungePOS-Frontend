package com.citucss.POS.dto;

public class StaffUserLoginRequest {
    private String name;
    private String role;
    private String pin;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getPin() { return pin; }
    public void setPin(String pin) { this.pin = pin; }
}
