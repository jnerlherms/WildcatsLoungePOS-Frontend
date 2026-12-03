package com.citucss.POS.service;

import com.citucss.POS.dto.StaffAttendanceOverrideRequest;
import com.citucss.POS.dto.StaffAttendanceRequest;
import com.citucss.POS.dto.StaffAttendanceResponse;
import com.citucss.POS.dto.StaffShiftRequest;
import com.citucss.POS.dto.StaffShiftResponse;
import com.citucss.POS.entity.StaffAttendance;
import com.citucss.POS.entity.StaffShift;
import com.citucss.POS.repository.StaffAttendanceRepository;
import com.citucss.POS.repository.StaffShiftRepository;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StaffScheduleService {

    private final StaffShiftRepository shiftRepository;
    private final StaffAttendanceRepository attendanceRepository;
    private final StaffUserService staffUserService;
    private final Map<String, String> dutyOverrides = new ConcurrentHashMap<>();
    private volatile LocalDate dutyOverrideDate = null;

    public StaffScheduleService(
        StaffShiftRepository shiftRepository,
        StaffAttendanceRepository attendanceRepository,
        StaffUserService staffUserService
    ) {
        this.shiftRepository = shiftRepository;
        this.attendanceRepository = attendanceRepository;
        this.staffUserService = staffUserService;
    }

    public List<StaffShiftResponse> getShifts(LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now();
        return shiftRepository.findByShiftDateOrderByRoleAscStartTimeAsc(targetDate)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    public List<StaffShiftResponse> getAllShifts() {
        return shiftRepository.findAll()
            .stream()
            .map(this::toResponse)
            .toList();
    }

    public List<StaffShiftResponse> getShiftsInRange(LocalDate startDate, LocalDate endDate) {
        if (startDate == null || endDate == null) {
            return getShifts(null);
        }
        if (endDate.isBefore(startDate)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "End date must not be before start date.");
        }
        return shiftRepository.findByShiftDateBetweenOrderByShiftDateAscRoleAscStartTimeAsc(startDate, endDate)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional
    public StaffShiftResponse createShift(StaffShiftRequest request) {
        validateShiftRequest(request);

        String role = normalizeRole(request.getRole());
        LocalDate shiftDate = request.getShiftDate();
        LocalTime startTime = request.getStartTime();
        LocalTime endTime = request.getEndTime();

        boolean overlaps = shiftRepository.findByShiftDateAndRoleOrderByStartTimeAsc(shiftDate, role)
            .stream()
            .anyMatch(shift -> startTime.isBefore(shift.getEndTime()) && endTime.isAfter(shift.getStartTime()));
        if (overlaps) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Another " + role.toLowerCase() + " shift already overlaps this time range."
            );
        }

        String staffName = request.getStaffName().trim();
        validateDailyHourCap(shiftDate, staffName, startTime, endTime);

        StaffShift shift = new StaffShift();
        shift.setShiftDate(shiftDate);
        shift.setRole(role);
        shift.setStaffName(staffName);
        shift.setStartTime(startTime);
        shift.setEndTime(endTime);
        shift.setColor(normalizeColor(request.getColor()));
        staffUserService.getOrCreateForRoster(staffName, role);
        return toResponse(shiftRepository.save(shift));
    }

    @Transactional
    public StaffShiftResponse updateShift(Long id, StaffShiftRequest request) {
        StaffShift shift = shiftRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shift not found: " + id));
        validateShiftRequest(request);

        String role = normalizeRole(request.getRole());
        LocalDate shiftDate = request.getShiftDate();
        LocalTime startTime = request.getStartTime();
        LocalTime endTime = request.getEndTime();

        boolean overlaps = shiftRepository.findByShiftDateAndRoleOrderByStartTimeAsc(shiftDate, role)
            .stream()
            .filter(existing -> !existing.getId().equals(id))
            .anyMatch(existing -> startTime.isBefore(existing.getEndTime()) && endTime.isAfter(existing.getStartTime()));
        if (overlaps) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Another " + role.toLowerCase() + " shift already overlaps this time range."
            );
        }

        String staffName = request.getStaffName().trim();
        validateDailyHourCap(shiftDate, staffName, startTime, endTime, id);

        shift.setShiftDate(shiftDate);
        shift.setRole(role);
        shift.setStaffName(staffName);
        shift.setStartTime(startTime);
        shift.setEndTime(endTime);
        shift.setColor(normalizeColor(request.getColor()));
        staffUserService.getOrCreateForRoster(staffName, role);
        return toResponse(shiftRepository.save(shift));
    }

    @Transactional
    public void deleteShift(Long id) {
        StaffShift shift = shiftRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shift not found: " + id));

        StaffAttendance open = attendanceRepository
            .findFirstByAttendanceDateAndRoleAndTimeOutIsNullOrderByTimeInDesc(
                shift.getShiftDate(),
                shift.getRole()
            );
        if (open != null) {
            boolean isScheduledStaff = sameName(open.getStaffName(), shift.getStaffName());
            boolean hasRemainingShift = shiftRepository
                .findByShiftDateAndRoleOrderByStartTimeAsc(shift.getShiftDate(), shift.getRole())
                .stream()
                .filter(item -> !item.getId().equals(id))
                .anyMatch(item ->
                    sameName(item.getStaffName(), open.getStaffName()) &&
                    !open.getTimeIn().isBefore(item.getStartTime()) &&
                    open.getTimeIn().isBefore(item.getEndTime())
                );
            if (isScheduledStaff || !hasRemainingShift) {
                LocalTime timeOut = LocalTime.now();
                if (timeOut.isBefore(open.getTimeIn())) {
                    timeOut = open.getTimeIn();
                }
                open.setTimeOut(timeOut);
                attendanceRepository.save(open);
            }
        }

        shiftRepository.delete(shift);
    }

    private boolean sameName(String left, String right) {
        return left != null && right != null && left.trim().equalsIgnoreCase(right.trim());
    }

    @Transactional
    public List<StaffShiftResponse> loadMockSchedule() {
        shiftRepository.deleteAll();
        shiftRepository.flush();

        LocalDate monday = LocalDate.now().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String[] cashiers = { "Anna", "Ben", "Anna", "Ben", "Anna" };
        String[] baristas = { "Rob", "Mia", "Rob", "Mia", "Rob" };

        for (int day = 0; day < 5; day++) {
            LocalDate date = monday.plusDays(day);
            createShift(buildMockRequest(date, "CASHIER", cashiers[day], "08:00", "12:00"));
            createShift(buildMockRequest(date, "CASHIER", cashiers[day], "13:00", "19:00"));
            createShift(buildMockRequest(date, "BARISTA", baristas[day], "08:00", "12:00"));
            createShift(buildMockRequest(date, "BARISTA", baristas[day], "13:00", "19:00"));
        }

        return getShifts(monday);
    }

    public Map<String, String> getActiveStaff() {
        LocalDate today = LocalDate.now();
        LocalTime now = LocalTime.now();
        autoClockOutAfterSevenPm(today, now);
        boolean hasOverrides = today.equals(dutyOverrideDate);
        Map<String, String> active = new LinkedHashMap<>();
        for (String role : List.of("CASHIER", "BARISTA")) {
            String overrideName = hasOverrides ? dutyOverrides.get(role) : null;
            if (overrideName != null && !overrideName.isBlank()) {
                StaffAttendance openAttendance = attendanceRepository
                    .findFirstByAttendanceDateAndRoleAndTimeOutIsNullOrderByTimeInDesc(today, role);
                if (openAttendance != null && sameName(openAttendance.getStaffName(), overrideName)) {
                    active.put(role, overrideName);
                } else {
                    dutyOverrides.remove(role);
                    active.put(role, findActiveName(today, now, role));
                }
            } else {
                active.put(role, findActiveName(today, now, role));
            }
        }
        active.entrySet().removeIf(entry -> entry.getValue() == null || entry.getValue().isBlank());
        return active;
    }

    public Map<String, String> getDutyOverrides() {
        if (!LocalDate.now().equals(dutyOverrideDate)) {
            return Map.of();
        }
        return new LinkedHashMap<>(dutyOverrides);
    }

    @Transactional
    public Map<String, String> setDutyOverride(String cashierName, String baristaName, boolean clearCashier, boolean clearBarista) {
        LocalDate today = LocalDate.now();
        LocalTime now = LocalTime.now();
        if (!today.equals(dutyOverrideDate)) {
            dutyOverrides.clear();
            dutyOverrideDate = today;
        }
        if (clearCashier) {
            dutyOverrides.remove("CASHIER");
        } else if (cashierName != null) {
            String trimmed = cashierName.trim();
            dutyOverrides.put("CASHIER", trimmed);
            syncDutyAttendance(today, now, "CASHIER", trimmed);
        }
        if (clearBarista) {
            dutyOverrides.remove("BARISTA");
        } else if (baristaName != null) {
            String trimmed = baristaName.trim();
            dutyOverrides.put("BARISTA", trimmed);
            syncDutyAttendance(today, now, "BARISTA", trimmed);
        }
        return getActiveStaff();
    }

    private void syncDutyAttendance(LocalDate today, LocalTime now, String role, String staffName) {
        StaffAttendance open = attendanceRepository
            .findFirstByAttendanceDateAndRoleAndTimeOutIsNullOrderByTimeInDesc(today, role);
        if (staffName.isEmpty()) {
            if (open != null) {
                open.setTimeOut(now.isBefore(open.getTimeIn()) ? open.getTimeIn() : now);
                open.setOverridden(true);
                attendanceRepository.save(open);
            }
            return;
        }
        if (open != null) {
            if (sameName(open.getStaffName(), staffName)) {
                if (!Boolean.TRUE.equals(open.getOverridden())) {
                    open.setOverridden(true);
                    attendanceRepository.save(open);
                }
                return;
            }
            open.setTimeOut(now.isBefore(open.getTimeIn()) ? open.getTimeIn() : now);
            open.setOverridden(true);
            attendanceRepository.save(open);
        }
        StaffAttendance attendance = new StaffAttendance();
        attendance.setAttendanceDate(today);
        attendance.setRole(role);
        attendance.setStaffName(staffName);
        attendance.setTimeIn(now);
        attendance.setOverridden(true);
        attendanceRepository.save(attendance);
    }

    public Map<String, String> clearDutyOverrides() {
        dutyOverrides.clear();
        dutyOverrideDate = null;
        return getActiveStaff();
    }

    public List<StaffAttendanceResponse> getAttendance(LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now();
        autoClockOutAfterSevenPm(targetDate, LocalTime.now());
        return attendanceRepository.findByAttendanceDateOrderByTimeInAsc(targetDate)
            .stream()
            .map(this::toAttendanceResponse)
            .toList();
    }

    public List<StaffAttendanceResponse> getAttendanceHistory(LocalDate startDate, LocalDate endDate) {
        LocalDate end = endDate != null ? endDate : LocalDate.now();
        LocalDate start = startDate != null ? startDate : end.minusDays(6);
        if (start.isAfter(end)) {
            LocalDate swapped = start;
            start = end;
            end = swapped;
        }
        autoClockOutAfterSevenPm(end, LocalTime.now());
        return attendanceRepository
            .findByAttendanceDateBetweenOrderByAttendanceDateDescTimeInDesc(start, end)
            .stream()
            .map(this::toAttendanceResponse)
            .toList();
    }

    @Transactional
    public synchronized StaffAttendanceResponse clockIn(StaffAttendanceRequest request) {
        validateAttendanceRequest(request);
        String requestedRole = normalizeRole(request.getRole());
        String staffName = request.getStaffName().trim();
        LocalDate today = LocalDate.now();
        LocalTime now = LocalTime.now();
        autoClockOutAfterSevenPm(today, now);
        String role = resolveStaffRole(staffName, requestedRole, today);
        validateRosterStaff(staffName, role);
        staffUserService.verifyPin(staffName, role, request.getPin());

        if (attendanceRepository.existsByAttendanceDateAndRoleAndTimeOutIsNull(today, role)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                ("CASHIER".equals(role) ? "Cashier" : "Barista") +
                    " is already timed in. Clock out first."
            );
        }

        StaffAttendance attendance = new StaffAttendance();
        attendance.setAttendanceDate(today);
        attendance.setRole(role);
        attendance.setStaffName(staffName);
        attendance.setTimeIn(now);
        return toAttendanceResponse(attendanceRepository.save(attendance));
    }

    @Transactional
    public StaffAttendanceResponse clockOut(StaffAttendanceRequest request) {
        validateAttendanceRequest(request);
        String requestedRole = normalizeRole(request.getRole());
        LocalDate today = LocalDate.now();
        LocalTime now = LocalTime.now();
        String requestedName = request.getStaffName() != null ? request.getStaffName().trim() : "";
        String role = requestedName.isEmpty()
            ? requestedRole
            : resolveStaffRole(requestedName, requestedRole, today);

        StaffAttendance open = attendanceRepository
            .findFirstByAttendanceDateAndRoleAndTimeOutIsNullOrderByTimeInDesc(today, role);
        if (open == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No active " + role.toLowerCase() + " time in found.");
        }
        String targetName = requestedName.isEmpty() ? open.getStaffName() : requestedName;
        if (!sameName(targetName, open.getStaffName())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Name does not match active staff.");
        }
        staffUserService.verifyPin(targetName, role, request.getPin());
        if (now.isBefore(open.getTimeIn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        open.setTimeOut(now);
        StaffAttendance saved = attendanceRepository.save(open);
        if (today.equals(dutyOverrideDate) && sameName(dutyOverrides.get(role), saved.getStaffName())) {
            dutyOverrides.remove(role);
        }
        return toAttendanceResponse(saved);
    }

    @Transactional
    public synchronized StaffAttendanceResponse overrideClockIn(StaffAttendanceOverrideRequest request) {
        if (request == null || request.getStaffName() == null || request.getStaffName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name is required.");
        }
        String role = normalizeRole(request.getRole());
        String staffName = request.getStaffName().trim();
        LocalDate date = request.getAttendanceDate() != null ? request.getAttendanceDate() : LocalDate.now();
        LocalTime timeIn = request.getTimeIn() != null ? request.getTimeIn() : LocalTime.now();
        LocalTime timeOut = request.getTimeOut();
        if (timeOut != null && timeOut.isBefore(timeIn)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        if (timeOut == null && attendanceRepository.existsByAttendanceDateAndRoleAndTimeOutIsNull(date, role)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                ("CASHIER".equals(role) ? "Cashier" : "Barista") +
                    " is already timed in on " + date + ". Override time out first."
            );
        }
        StaffAttendance attendance = new StaffAttendance();
        attendance.setAttendanceDate(date);
        attendance.setRole(role);
        attendance.setStaffName(staffName);
        attendance.setTimeIn(timeIn);
        attendance.setTimeOut(timeOut);
        attendance.setOverridden(true);
        return toAttendanceResponse(attendanceRepository.save(attendance));
    }

    @Transactional
    public void deleteAttendance(Long id) {
        StaffAttendance attendance = attendanceRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Attendance record not found."));
        attendanceRepository.delete(attendance);
    }

    @Transactional
    public StaffAttendanceResponse overrideClockOut(StaffAttendanceOverrideRequest request) {
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Override request is required.");
        }
        LocalTime timeOut = request.getTimeOut() != null ? request.getTimeOut() : LocalTime.now();
        StaffAttendance open;
        if (request.getId() != null) {
            open = attendanceRepository.findById(request.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Attendance record not found."));
            if (open.getTimeOut() != null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff member is already timed out.");
            }
        } else {
            String role = normalizeRole(request.getRole());
            LocalDate date = request.getAttendanceDate() != null ? request.getAttendanceDate() : LocalDate.now();
            open = attendanceRepository
                .findFirstByAttendanceDateAndRoleAndTimeOutIsNullOrderByTimeInDesc(date, role);
            if (open == null) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No active " + role.toLowerCase(Locale.ROOT) + " time in found on " + date + "."
                );
            }
        }
        if (timeOut.isBefore(open.getTimeIn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        open.setTimeOut(timeOut);
        open.setOverridden(true);
        StaffAttendance saved = attendanceRepository.save(open);
        if (saved.getAttendanceDate().equals(dutyOverrideDate) && sameName(dutyOverrides.get(saved.getRole()), saved.getStaffName())) {
            dutyOverrides.remove(saved.getRole());
        }
        return toAttendanceResponse(saved);
    }

    @Transactional
    public StaffAttendanceResponse overrideUpdateAttendance(Long id, StaffAttendanceOverrideRequest request) {
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Override request is required.");
        }
        StaffAttendance attendance = attendanceRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Attendance record not found."));
        if (request.getStaffName() != null && !request.getStaffName().isBlank()) {
            attendance.setStaffName(request.getStaffName().trim());
        }
        if (request.getRole() != null && !request.getRole().isBlank()) {
            attendance.setRole(normalizeRole(request.getRole()));
        }
        if (request.getAttendanceDate() != null) {
            attendance.setAttendanceDate(request.getAttendanceDate());
        }
        if (request.getTimeIn() != null) {
            attendance.setTimeIn(request.getTimeIn());
        }
        if (Boolean.TRUE.equals(request.getClearTimeOut())) {
            attendance.setTimeOut(null);
        } else if (request.getTimeOut() != null) {
            attendance.setTimeOut(request.getTimeOut());
        }
        if (attendance.getTimeOut() != null && attendance.getTimeOut().isBefore(attendance.getTimeIn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        attendance.setOverridden(true);
        return toAttendanceResponse(attendanceRepository.save(attendance));
    }

    private void autoClockOutAfterSevenPm(LocalDate date, LocalTime now) {
        LocalTime autoOut = LocalTime.of(19, 0);
        if (date == null || !date.equals(LocalDate.now()) || now.isBefore(autoOut)) {
            return;
        }
        boolean hasOverrides = date.equals(dutyOverrideDate);
        List<StaffAttendance> openRecords = attendanceRepository
            .findByAttendanceDateOrderByTimeInAsc(date)
            .stream()
            .filter(attendance -> attendance.getTimeOut() == null)
            .filter(attendance -> !attendance.getTimeIn().isAfter(autoOut))
            .filter(attendance -> !(hasOverrides
                && dutyOverrides.containsKey(attendance.getRole())
                && !dutyOverrides.get(attendance.getRole()).isEmpty()))
            .toList();
        if (openRecords.isEmpty()) {
            return;
        }
        for (StaffAttendance attendance : openRecords) {
            LocalTime timeOut = attendance.getTimeIn().isAfter(autoOut)
                ? attendance.getTimeIn()
                : autoOut;
            attendance.setTimeOut(timeOut);
        }
        attendanceRepository.saveAll(openRecords);
    }

    private String findActiveName(LocalDate date, LocalTime time, String role) {
        List<StaffAttendance> open = attendanceRepository
            .findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(date);
        String roleName = open.stream()
            .filter(record -> role.equals(record.getRole()))
            .filter(record -> !record.getTimeIn().isAfter(time))
            .map(StaffAttendance::getStaffName)
            .findFirst()
            .orElse("");
        if (!roleName.isEmpty()) {
            return roleName;
        }
        return "";
    }

    private StaffAttendance findAttendanceForShift(StaffShift shift) {
        return attendanceRepository.findByAttendanceDateAndRoleOrderByTimeInAsc(shift.getShiftDate(), shift.getRole())
            .stream()
            .filter(attendance -> attendance.getTimeIn().isBefore(shift.getEndTime()))
            .filter(attendance -> attendance.getTimeOut() == null || attendance.getTimeOut().isAfter(shift.getStartTime()))
            .findFirst()
            .orElse(null);
    }

    private void validateShiftRequest(StaffShiftRequest request) {
        if (request == null || request.getShiftDate() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shift date is required.");
        }
        if (request.getStaffName() == null || request.getStaffName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name is required.");
        }
        if (request.getStartTime() == null || request.getEndTime() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shift start and end times are required.");
        }
        if (!request.getEndTime().isAfter(request.getStartTime())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shift end time must be after start time.");
        }
        normalizeRole(request.getRole());
    }

    private void validateAttendanceRequest(StaffAttendanceRequest request) {
        if (request == null || request.getStaffName() == null || request.getStaffName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name is required.");
        }
    }

    private void validateRosterStaff(String staffName, String role) {
        boolean inRoster =
            shiftRepository.existsByStaffNameIgnoreCaseAndRole(staffName, "CASHIER") ||
            shiftRepository.existsByStaffNameIgnoreCaseAndRole(staffName, "BARISTA");
        if (!inRoster) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                staffName + " is not in the staff schedule."
            );
        }
    }

    private String resolveStaffRole(String staffName, String requestedRole, LocalDate date) {
        List<StaffShift> shifts = shiftRepository.findByStaffNameIgnoreCase(staffName);
        if (shifts.isEmpty()) {
            return requestedRole;
        }
        String preferred = String.valueOf(requestedRole).trim().toUpperCase(Locale.ROOT);
        StaffShift shift = shifts.stream()
            .filter(item -> date.equals(item.getShiftDate()))
            .filter(item -> preferred.equals(String.valueOf(item.getRole()).trim().toUpperCase(Locale.ROOT)))
            .findFirst()
            .orElseGet(() -> shifts.stream()
                .filter(item -> date.equals(item.getShiftDate()))
                .findFirst()
                .orElseGet(() -> shifts.stream()
                    .filter(item -> preferred.equals(String.valueOf(item.getRole()).trim().toUpperCase(Locale.ROOT)))
                    .findFirst()
                    .orElse(shifts.get(0))));
        String resolved = String.valueOf(shift.getRole()).trim().toUpperCase(Locale.ROOT);
        return "BARISTA".equals(resolved) ? "BARISTA" : "CASHIER";
    }

    private String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role must be CASHIER or BARISTA.");
        }
        String normalized = role.trim().toUpperCase();
        if (!"CASHIER".equals(normalized) && !"BARISTA".equals(normalized)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role must be CASHIER or BARISTA.");
        }
        return normalized;
    }

    private String normalizeColor(String color) {
        if (color == null || color.isBlank()) {
            return null;
        }
        String normalized = color.trim();
        if (!normalized.matches("^#[0-9a-fA-F]{6}$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Color must be a valid hex value.");
        }
        return normalized;
    }

    private void validateDailyHourCap(
        LocalDate shiftDate,
        String staffName,
        LocalTime startTime,
        LocalTime endTime
    ) {
        validateDailyHourCap(shiftDate, staffName, startTime, endTime, null);
    }

    private void validateDailyHourCap(
        LocalDate shiftDate,
        String staffName,
        LocalTime startTime,
        LocalTime endTime,
        Long excludeId
    ) {
        Duration total = shiftRepository.findByShiftDateAndStaffNameIgnoreCase(shiftDate, staffName)
            .stream()
            .filter(shift -> excludeId == null || !shift.getId().equals(excludeId))
            .map(shift -> Duration.between(shift.getStartTime(), shift.getEndTime()))
            .reduce(Duration.ZERO, Duration::plus)
            .plus(Duration.between(startTime, endTime));

        if (total.compareTo(Duration.ofHours(10)) > 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                staffName + " cannot exceed 10 hours on " + shiftDate + "."
            );
        }
    }

    private StaffShiftRequest buildMockRequest(
        LocalDate date,
        String role,
        String staffName,
        String startTime,
        String endTime
    ) {
        StaffShiftRequest request = new StaffShiftRequest();
        request.setShiftDate(date);
        request.setRole(role);
        request.setStaffName(staffName);
        request.setStartTime(LocalTime.parse(startTime));
        request.setEndTime(LocalTime.parse(endTime));
        return request;
    }

    private StaffShiftResponse toResponse(StaffShift shift) {
        StaffAttendance attendance = findAttendanceForShift(shift);
        String coveredByName = null;
        LocalTime timeIn = null;
        LocalTime timeOut = null;
        if (attendance != null) {
            timeIn = attendance.getTimeIn();
            timeOut = attendance.getTimeOut();
            if (!attendance.getStaffName().equalsIgnoreCase(shift.getStaffName())) {
                coveredByName = attendance.getStaffName();
            }
        }
        return new StaffShiftResponse(
            shift.getId(),
            shift.getShiftDate(),
            shift.getRole(),
            shift.getStaffName(),
            shift.getStartTime(),
            shift.getEndTime(),
            shift.getColor(),
            coveredByName,
            timeIn,
            timeOut
        );
    }

    private StaffAttendanceResponse toAttendanceResponse(StaffAttendance attendance) {
        return new StaffAttendanceResponse(
            attendance.getId(),
            attendance.getAttendanceDate(),
            attendance.getRole(),
            attendance.getStaffName(),
            attendance.getTimeIn(),
            attendance.getTimeOut(),
            Boolean.TRUE.equals(attendance.getOverridden())
        );
    }
}
