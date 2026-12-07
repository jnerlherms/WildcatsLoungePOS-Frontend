package com.citucss.POS.controller;

import com.citucss.POS.dto.StaffAttendanceOverrideRequest;
import com.citucss.POS.dto.StaffAttendanceRequest;
import com.citucss.POS.dto.StaffAttendanceResponse;
import com.citucss.POS.dto.StaffShiftRequest;
import com.citucss.POS.dto.StaffShiftResponse;
import com.citucss.POS.service.StaffScheduleService;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/shifts")
public class StaffShiftController {

    private final StaffScheduleService scheduleService;

    public StaffShiftController(StaffScheduleService scheduleService) {
        this.scheduleService = scheduleService;
    }

    @GetMapping
    public List<StaffShiftResponse> getShifts(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        if (date != null) {
            return scheduleService.getShifts(date);
        }
        return scheduleService.getShiftsInRange(startDate, endDate);
    }

    @GetMapping("/all")
    public List<StaffShiftResponse> getAllShifts() {
        return scheduleService.getAllShifts();
    }

    @GetMapping("/active")
    public Map<String, String> getActiveStaff() {
        return scheduleService.getActiveStaff();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StaffShiftResponse createShift(@RequestBody StaffShiftRequest request) {
        return scheduleService.createShift(request);
    }

    @PutMapping("/{id}")
    public StaffShiftResponse updateShift(@PathVariable Long id, @RequestBody StaffShiftRequest request) {
        return scheduleService.updateShift(id, request);
    }

    @GetMapping("/attendance")
    public List<StaffAttendanceResponse> getAttendance(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        return scheduleService.getAttendance(date);
    }

    @GetMapping("/attendance/history")
    public List<StaffAttendanceResponse> getAttendanceHistory(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        return scheduleService.getAttendanceHistory(startDate, endDate);
    }

    @PostMapping("/attendance/clock-in")
    public StaffAttendanceResponse clockIn(@RequestBody StaffAttendanceRequest request) {
        StaffAttendanceResponse res = scheduleService.clockIn(request);
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @PostMapping("/attendance/clock-out")
    public StaffAttendanceResponse clockOut(@RequestBody StaffAttendanceRequest request) {
        StaffAttendanceResponse res = scheduleService.clockOut(request);
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @PostMapping("/override/clock-in")
    public StaffAttendanceResponse overrideClockIn(@RequestBody StaffAttendanceOverrideRequest request) {
        StaffAttendanceResponse res = scheduleService.overrideClockIn(request);
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @PostMapping("/override/clock-out")
    public StaffAttendanceResponse overrideClockOut(@RequestBody StaffAttendanceOverrideRequest request) {
        StaffAttendanceResponse res = scheduleService.overrideClockOut(request);
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @PutMapping("/override/{id}")
    public StaffAttendanceResponse overrideUpdateAttendance(
        @PathVariable Long id,
        @RequestBody StaffAttendanceOverrideRequest request
    ) {
        StaffAttendanceResponse res = scheduleService.overrideUpdateAttendance(id, request);
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @DeleteMapping("/override/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAttendance(@PathVariable Long id) {
        scheduleService.deleteAttendance(id);
        SseController.broadcast("attendance-updated", id);
    }

    @GetMapping("/override/duty")
    public Map<String, String> getDutyOverrides() {
        return scheduleService.getDutyOverrides();
    }

    @PutMapping("/override/duty")
    public Map<String, String> setDutyOverride(@RequestBody Map<String, Object> body) {
        String staff1 = body.get("staff1") != null ? String.valueOf(body.get("staff1")) : null;
        String staff2 = body.get("staff2") != null ? String.valueOf(body.get("staff2")) : null;
        boolean clearStaff1 = Boolean.TRUE.equals(body.get("clearStaff1"));
        boolean clearStaff2 = Boolean.TRUE.equals(body.get("clearStaff2"));
        Map<String, String> res = scheduleService.setDutyOverride(staff1, staff2, clearStaff1, clearStaff2);
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @DeleteMapping("/override/duty")
    public Map<String, String> clearDutyOverrides() {
        Map<String, String> res = scheduleService.clearDutyOverrides();
        SseController.broadcast("attendance-updated", res);
        return res;
    }

    @PostMapping("/mock")
    public List<StaffShiftResponse> loadMockSchedule() {
        return scheduleService.loadMockSchedule();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteShift(@PathVariable Long id) {
        scheduleService.deleteShift(id);
    }
}
