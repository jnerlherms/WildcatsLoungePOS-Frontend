package com.citucss.POS.dto;

import java.time.LocalDate;
import java.time.LocalTime;

public class StaffAttendanceResponse {
    private Long id;
    private LocalDate attendanceDate;
    private String role;
    private String staffName;
    private LocalTime timeIn;
    private LocalTime timeOut;
    private boolean overridden;

    public StaffAttendanceResponse(
        Long id,
        LocalDate attendanceDate,
        String role,
        String staffName,
        LocalTime timeIn,
        LocalTime timeOut,
        boolean overridden
    ) {
        this.id = id;
        this.attendanceDate = attendanceDate;
        this.role = role;
        this.staffName = staffName;
        this.timeIn = timeIn;
        this.timeOut = timeOut;
        this.overridden = overridden;
    }

    public Long getId() {
        return id;
    }

    public LocalDate getAttendanceDate() {
        return attendanceDate;
    }

    public String getRole() {
        return role;
    }

    public String getStaffName() {
        return staffName;
    }

    public LocalTime getTimeIn() {
        return timeIn;
    }

    public LocalTime getTimeOut() {
        return timeOut;
    }

    public boolean isOverridden() {
        return overridden;
    }
}
