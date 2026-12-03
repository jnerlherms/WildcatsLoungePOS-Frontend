package com.citucss.POS.dto;

import java.time.LocalDate;
import java.time.LocalTime;

public class StaffShiftResponse {
    private Long id;
    private LocalDate shiftDate;
    private String role;
    private String staffName;
    private LocalTime startTime;
    private LocalTime endTime;
    private String color;
    private String coveredByName;
    private LocalTime timeIn;
    private LocalTime timeOut;

    public StaffShiftResponse(
        Long id,
        LocalDate shiftDate,
        String role,
        String staffName,
        LocalTime startTime,
        LocalTime endTime,
        String color,
        String coveredByName,
        LocalTime timeIn,
        LocalTime timeOut
    ) {
        this.id = id;
        this.shiftDate = shiftDate;
        this.role = role;
        this.staffName = staffName;
        this.startTime = startTime;
        this.endTime = endTime;
        this.color = color;
        this.coveredByName = coveredByName;
        this.timeIn = timeIn;
        this.timeOut = timeOut;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public LocalDate getShiftDate() {
        return shiftDate;
    }

    public void setShiftDate(LocalDate shiftDate) {
        this.shiftDate = shiftDate;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public String getStaffName() {
        return staffName;
    }

    public void setStaffName(String staffName) {
        this.staffName = staffName;
    }

    public LocalTime getStartTime() {
        return startTime;
    }

    public void setStartTime(LocalTime startTime) {
        this.startTime = startTime;
    }

    public LocalTime getEndTime() {
        return endTime;
    }

    public void setEndTime(LocalTime endTime) {
        this.endTime = endTime;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public String getCoveredByName() {
        return coveredByName;
    }

    public void setCoveredByName(String coveredByName) {
        this.coveredByName = coveredByName;
    }

    public LocalTime getTimeIn() {
        return timeIn;
    }

    public void setTimeIn(LocalTime timeIn) {
        this.timeIn = timeIn;
    }

    public LocalTime getTimeOut() {
        return timeOut;
    }

    public void setTimeOut(LocalTime timeOut) {
        this.timeOut = timeOut;
    }
}
