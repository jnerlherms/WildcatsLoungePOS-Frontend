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
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StaffScheduleService {

    private static final String STAFF_1_SLOT = "staff1";
    private static final String STAFF_2_SLOT = "staff2";

    // The attendance table stores whole seconds, so a time captured just before
    // the next second can round up to one second in the future. Allow a small
    // grace window so a record created "now" is visible immediately.
    private static final long TIME_ROUNDING_GRACE_SECONDS = 1;

    private final StaffShiftRepository shiftRepository;
    private final StaffAttendanceRepository attendanceRepository;
    private final StaffUserService staffUserService;
    private final Map<String, String> dutyOverrides = new ConcurrentHashMap<>();
    private volatile LocalDate dutyOverrideDate = null;

    @Value("${app.timezone:Asia/Manila}")
    private String appTimezone;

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
        LocalDate targetDate = date != null ? date : businessToday();
        return shiftRepository.findByShiftDateOrderByStartTimeAsc(targetDate)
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
        return shiftRepository.findByShiftDateBetweenOrderByShiftDateAscStartTimeAsc(startDate, endDate)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional
    public StaffShiftResponse createShift(StaffShiftRequest request) {
        validateShiftRequest(request);

        LocalDate shiftDate = request.getShiftDate();
        LocalTime startTime = request.getStartTime();
        LocalTime endTime = request.getEndTime();
        String staffName = request.getStaffName().trim();

        validateNoOverlap(shiftDate, staffName, startTime, endTime, null);
        validateDailyHourCap(shiftDate, staffName, startTime, endTime);

        StaffShift shift = new StaffShift();
        shift.setShiftDate(shiftDate);
        shift.setStaffName(staffName);
        shift.setStartTime(startTime);
        shift.setEndTime(endTime);
        shift.setColor(normalizeColor(request.getColor()));
        staffUserService.getOrCreateForRoster(staffName);
        return toResponse(shiftRepository.save(shift));
    }

    @Transactional
    public StaffShiftResponse updateShift(Long id, StaffShiftRequest request) {
        StaffShift shift = shiftRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shift not found: " + id));
        validateShiftRequest(request);

        LocalDate shiftDate = request.getShiftDate();
        LocalTime startTime = request.getStartTime();
        LocalTime endTime = request.getEndTime();
        String staffName = request.getStaffName().trim();

        validateNoOverlap(shiftDate, staffName, startTime, endTime, id);
        validateDailyHourCap(shiftDate, staffName, startTime, endTime, id);

        shift.setShiftDate(shiftDate);
        shift.setStaffName(staffName);
        shift.setStartTime(startTime);
        shift.setEndTime(endTime);
        shift.setColor(normalizeColor(request.getColor()));
        staffUserService.getOrCreateForRoster(staffName);
        return toResponse(shiftRepository.save(shift));
    }

    @Transactional
    public void deleteShift(Long id) {
        StaffShift shift = shiftRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shift not found: " + id));

        StaffAttendance open = findOpenByName(shift.getShiftDate(), shift.getStaffName());
        if (open != null) {
            boolean hasRemainingShift = shiftRepository
                .findByShiftDateOrderByStartTimeAsc(shift.getShiftDate())
                .stream()
                .filter(item -> !item.getId().equals(id))
                .anyMatch(item ->
                    sameName(item.getStaffName(), open.getStaffName()) &&
                    !open.getTimeIn().isBefore(item.getStartTime()) &&
                    open.getTimeIn().isBefore(item.getEndTime())
                );
            if (!hasRemainingShift) {
                LocalTime timeOut = nowToSecond();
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

    private ZoneId zoneId() {
        try {
            return ZoneId.of(appTimezone);
        } catch (Exception ex) {
            return ZoneId.of("Asia/Manila");
        }
    }

    private LocalDate businessToday() {
        return LocalDate.now(zoneId());
    }

    private LocalTime nowToSecond() {
        return LocalTime.now(zoneId()).withNano(0);
    }

    @Transactional
    public List<StaffShiftResponse> loadMockSchedule() {
        shiftRepository.deleteAll();
        shiftRepository.flush();

        LocalDate monday = businessToday().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String[] firstStaff = { "Anna", "Rob", "Mia", "Ben", "Anna" };
        String[] secondStaff = { "Rob", "Mia", "Ben", "Anna", "Rob" };

        for (int day = 0; day < 5; day++) {
            LocalDate date = monday.plusDays(day);
            createShift(buildMockRequest(date, firstStaff[day], "08:00", "12:00"));
            createShift(buildMockRequest(date, firstStaff[day], "13:00", "19:00"));
            createShift(buildMockRequest(date, secondStaff[day], "08:00", "12:00"));
            createShift(buildMockRequest(date, secondStaff[day], "13:00", "19:00"));
        }

        return getShifts(monday);
    }

    public Map<String, String> getActiveStaff() {
        LocalDate today = businessToday();
        LocalTime now = nowToSecond();
        autoClockOutAfterSevenPm(today, now);
        List<StaffAttendance> openRecords = attendanceRepository
            .findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(today)
            .stream()
            .filter(record -> !record.getTimeIn().isAfter(now.plusSeconds(TIME_ROUNDING_GRACE_SECONDS)))
            .toList();

        Map<String, String> active = new LinkedHashMap<>();
        if (openRecords.isEmpty()) {
            return active;
        }

        boolean hasOverrides = today.equals(dutyOverrideDate);
        final String overrideStaff1 = hasOverrides ? resolveOverride(STAFF_1_SLOT, openRecords) : null;
        final String overrideStaff2 = hasOverrides ? resolveOverride(STAFF_2_SLOT, openRecords) : null;

        // Any timed-in staff can be assigned to either station.
        List<StaffAttendance> unassigned = new ArrayList<>(openRecords);
        if (overrideStaff1 != null) {
            unassigned.removeIf(record -> sameName(record.getStaffName(), overrideStaff1));
        }
        if (overrideStaff2 != null) {
            unassigned.removeIf(record -> sameName(record.getStaffName(), overrideStaff2));
        }

        String staff1 = overrideStaff1;
        String staff2 = overrideStaff2;
        if (staff1 == null && !unassigned.isEmpty()) {
            staff1 = unassigned.remove(0).getStaffName();
        }
        if (staff2 == null && !unassigned.isEmpty()) {
            staff2 = unassigned.remove(0).getStaffName();
        }

        if (staff1 != null && !staff1.isBlank()) {
            active.put(STAFF_1_SLOT, staff1);
        }
        if (staff2 != null && !staff2.isBlank()) {
            active.put(STAFF_2_SLOT, staff2);
        }
        return active;
    }

    private String resolveOverride(String slot, List<StaffAttendance> openRecords) {
        String name = dutyOverrides.get(slot);
        if (name == null || name.isBlank()) {
            return null;
        }
        boolean timedIn = openRecords.stream()
            .anyMatch(record -> sameName(record.getStaffName(), name));
        return timedIn ? name : null;
    }

    public Map<String, String> getDutyOverrides() {
        if (!businessToday().equals(dutyOverrideDate)) {
            return Map.of();
        }
        return new LinkedHashMap<>(dutyOverrides);
    }

    @Transactional
    public Map<String, String> setDutyOverride(
        String staff1,
        String staff2,
        boolean clearStaff1,
        boolean clearStaff2
    ) {
        LocalDate today = businessToday();
        LocalTime now = nowToSecond();
        if (!today.equals(dutyOverrideDate)) {
            dutyOverrides.clear();
            dutyOverrideDate = today;
        }

        // Snapshot who is currently shown in each station so that clearing a
        // station also works when no explicit override was set.
        Map<String, String> current = getActiveStaff();

        if (clearStaff1) {
            clearDutySlot(STAFF_1_SLOT, current.get(STAFF_1_SLOT), today, now);
        } else if (staff1 != null) {
            updateDutySlot(STAFF_1_SLOT, staff1, current.get(STAFF_1_SLOT), today, now);
        }

        if (clearStaff2) {
            clearDutySlot(STAFF_2_SLOT, current.get(STAFF_2_SLOT), today, now);
        } else if (staff2 != null) {
            updateDutySlot(STAFF_2_SLOT, staff2, current.get(STAFF_2_SLOT), today, now);
        }
        return getActiveStaff();
    }

    private void updateDutySlot(
        String slot,
        String rawName,
        String currentName,
        LocalDate today,
        LocalTime now
    ) {
        String name = rawName == null ? "" : rawName.trim();
        if (name.isEmpty()) {
            clearDutySlot(slot, currentName, today, now);
            return;
        }
        dutyOverrides.put(slot, name);
        ensureTimedIn(today, now, name);
    }

    private void clearDutySlot(String slot, String currentName, LocalDate today, LocalTime now) {
        String previous = dutyOverrides.remove(slot);
        if (previous == null || previous.isBlank()) {
            previous = currentName;
        }
        if (previous == null || previous.isBlank()) {
            return;
        }
        // Keep the staff member timed in while they still cover the other station.
        if (sameName(previous, dutyOverrides.get(otherSlot(slot)))) {
            return;
        }
        clockOutByName(today, now, previous);
    }

    private String otherSlot(String slot) {
        return STAFF_1_SLOT.equals(slot) ? STAFF_2_SLOT : STAFF_1_SLOT;
    }

    private void ensureTimedIn(LocalDate today, LocalTime now, String staffName) {
        if (findOpenByName(today, staffName) != null) {
            return;
        }
        StaffAttendance attendance = new StaffAttendance();
        attendance.setAttendanceDate(today);
        attendance.setStaffName(staffName);
        attendance.setTimeIn(now);
        attendance.setOverridden(true);
        attendanceRepository.save(attendance);
    }

    private StaffAttendance findOpenByName(LocalDate date, String staffName) {
        return attendanceRepository
            .findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(date)
            .stream()
            .filter(record -> sameName(record.getStaffName(), staffName))
            .findFirst()
            .orElse(null);
    }

    private boolean clockOutByName(LocalDate date, LocalTime timeOut, String staffName) {
        StaffAttendance open = findOpenByName(date, staffName);
        if (open == null) {
            return false;
        }
        open.setTimeOut(timeOut.isBefore(open.getTimeIn()) ? open.getTimeIn() : timeOut);
        open.setOverridden(true);
        attendanceRepository.save(open);
        return true;
    }

    public Map<String, String> clearDutyOverrides() {
        dutyOverrides.clear();
        dutyOverrideDate = null;
        return getActiveStaff();
    }

    public List<StaffAttendanceResponse> getAttendance(LocalDate date) {
        LocalDate targetDate = date != null ? date : businessToday();
        autoClockOutAfterSevenPm(targetDate, nowToSecond());
        return attendanceRepository.findByAttendanceDateOrderByTimeInAsc(targetDate)
            .stream()
            .map(this::toAttendanceResponse)
            .toList();
    }

    public List<StaffAttendanceResponse> getAttendanceHistory(LocalDate startDate, LocalDate endDate) {
        LocalDate end = endDate != null ? endDate : businessToday();
        LocalDate start = startDate != null ? startDate : end.minusDays(6);
        if (start.isAfter(end)) {
            LocalDate swapped = start;
            start = end;
            end = swapped;
        }
        autoClockOutAfterSevenPm(end, nowToSecond());
        return attendanceRepository
            .findByAttendanceDateBetweenOrderByAttendanceDateDescTimeInDesc(start, end)
            .stream()
            .map(this::toAttendanceResponse)
            .toList();
    }

    @Transactional
    public synchronized StaffAttendanceResponse clockIn(StaffAttendanceRequest request) {
        validateAttendanceRequest(request);
        String staffName = request.getStaffName().trim();
        LocalDate today = businessToday();
        LocalTime now = nowToSecond();
        autoClockOutAfterSevenPm(today, now);
        validateRosterStaff(staffName);
        staffUserService.verifyPin(staffName, request.getPin());

        // Many staff may be timed in at once. Only the same staff member
        // cannot have two open records.
        if (hasOpenAttendance(today, staffName)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                staffName + " is already timed in. Clock out first."
            );
        }

        StaffAttendance attendance = new StaffAttendance();
        attendance.setAttendanceDate(today);
        attendance.setStaffName(staffName);
        attendance.setTimeIn(now);
        return toAttendanceResponse(attendanceRepository.save(attendance));
    }

    private boolean hasOpenAttendance(LocalDate date, String staffName) {
        return attendanceRepository
            .findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(date)
            .stream()
            .anyMatch(record -> sameName(record.getStaffName(), staffName));
    }

    @Transactional
    public StaffAttendanceResponse clockOut(StaffAttendanceRequest request) {
        validateAttendanceRequest(request);
        LocalDate today = businessToday();
        LocalTime now = nowToSecond();
        String requestedName = request.getStaffName().trim();

        StaffAttendance open = findOpenAttendance(today, requestedName);
        if (open == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "No active time in found for " + requestedName + "."
            );
        }
        if (!sameName(requestedName, open.getStaffName())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Name does not match active staff.");
        }
        staffUserService.verifyPin(open.getStaffName(), request.getPin());
        if (now.plusSeconds(TIME_ROUNDING_GRACE_SECONDS).isBefore(open.getTimeIn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        open.setTimeOut(now.isBefore(open.getTimeIn()) ? open.getTimeIn() : now);
        StaffAttendance saved = attendanceRepository.save(open);
        removeDutyOverridesFor(saved);
        return toAttendanceResponse(saved);
    }

    private StaffAttendance findOpenAttendance(LocalDate date, String staffName) {
        if (staffName == null || staffName.isBlank()) {
            return null;
        }
        return attendanceRepository
            .findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(date)
            .stream()
            .filter(record -> sameName(record.getStaffName(), staffName))
            .findFirst()
            .orElse(null);
    }

    private void removeDutyOverridesFor(StaffAttendance attendance) {
        if (attendance == null || attendance.getAttendanceDate() == null
            || dutyOverrideDate == null
            || !attendance.getAttendanceDate().equals(dutyOverrideDate)) {
            return;
        }
        if (sameName(dutyOverrides.get(STAFF_1_SLOT), attendance.getStaffName())) {
            dutyOverrides.remove(STAFF_1_SLOT);
        }
        if (sameName(dutyOverrides.get(STAFF_2_SLOT), attendance.getStaffName())) {
            dutyOverrides.remove(STAFF_2_SLOT);
        }
    }

    @Transactional
    public synchronized StaffAttendanceResponse overrideClockIn(StaffAttendanceOverrideRequest request) {
        if (request == null || request.getStaffName() == null || request.getStaffName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name is required.");
        }
        String staffName = request.getStaffName().trim();
        LocalDate date = request.getAttendanceDate() != null ? request.getAttendanceDate() : businessToday();
        LocalTime timeIn = request.getTimeIn() != null ? request.getTimeIn() : nowToSecond();
        LocalTime timeOut = request.getTimeOut();
        if (timeOut != null && timeOut.isBefore(timeIn)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        if (timeOut == null && hasOpenAttendance(date, staffName)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                staffName + " is already timed in on " + date + ". Override time out first."
            );
        }
        StaffAttendance attendance = new StaffAttendance();
        attendance.setAttendanceDate(date);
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
        removeDutyOverridesFor(attendance);
        attendanceRepository.delete(attendance);
    }

    @Transactional
    public StaffAttendanceResponse overrideClockOut(StaffAttendanceOverrideRequest request) {
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Override request is required.");
        }
        LocalTime timeOut = request.getTimeOut() != null ? request.getTimeOut() : nowToSecond();
        StaffAttendance open;
        if (request.getId() != null) {
            open = attendanceRepository.findById(request.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Attendance record not found."));
            if (open.getTimeOut() != null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff member is already timed out.");
            }
        } else {
            LocalDate date = request.getAttendanceDate() != null ? request.getAttendanceDate() : businessToday();
            String staffName = request.getStaffName() != null ? request.getStaffName().trim() : "";
            if (!staffName.isEmpty()) {
                open = findOpenByName(date, staffName);
            } else {
                List<StaffAttendance> openRecords = attendanceRepository
                    .findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(date);
                open = openRecords.isEmpty() ? null : openRecords.get(openRecords.size() - 1);
            }
            if (open == null) {
                String label = staffName.isEmpty()
                    ? "active time in"
                    : "active time in for " + staffName;
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No " + label + " found on " + date + "."
                );
            }
        }
        if (timeOut.plusSeconds(TIME_ROUNDING_GRACE_SECONDS).isBefore(open.getTimeIn())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Time out must be after time in.");
        }
        open.setTimeOut(timeOut.isBefore(open.getTimeIn()) ? open.getTimeIn() : timeOut);
        open.setOverridden(true);
        StaffAttendance saved = attendanceRepository.save(open);
        removeDutyOverridesFor(saved);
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
        if (date == null || !date.equals(businessToday()) || now.isBefore(autoOut)) {
            return;
        }
        boolean hasOverrides = date.equals(dutyOverrideDate);
        List<StaffAttendance> openRecords = attendanceRepository
            .findByAttendanceDateOrderByTimeInAsc(date)
            .stream()
            .filter(attendance -> attendance.getTimeOut() == null)
            .filter(attendance -> !attendance.getTimeIn().isAfter(autoOut))
            .filter(attendance -> !(hasOverrides && isDutyOverrideStaff(attendance.getStaffName())))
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

    private boolean isDutyOverrideStaff(String staffName) {
        return dutyOverrides.values().stream()
            .anyMatch(name -> sameName(name, staffName));
    }

    private StaffAttendance findAttendanceForShift(StaffShift shift) {
        List<StaffAttendance> overlapping = attendanceRepository
            .findByAttendanceDateOrderByTimeInAsc(shift.getShiftDate())
            .stream()
            .filter(attendance -> attendance.getTimeIn().isBefore(shift.getEndTime()))
            .filter(attendance ->
                attendance.getTimeOut() == null ||
                attendance.getTimeOut().isAfter(shift.getStartTime())
            )
            .toList();
        // Prefer the scheduled staff, then any covering staff.
        return overlapping.stream()
            .filter(attendance -> sameName(attendance.getStaffName(), shift.getStaffName()))
            .findFirst()
            .orElse(overlapping.isEmpty() ? null : overlapping.get(0));
    }

    private void validateShiftRequest(StaffShiftRequest request) {
        if (request == null || request.getShiftDate() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shift date is required.");
        }
        if (request.getStaffName() == null || request.getStaffName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name is required.");
        }
        if (request.getStartTime() == null || request.getEndTime() == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Shift start and end times are required."
            );
        }
        if (!request.getEndTime().isAfter(request.getStartTime())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shift end time must be after start time.");
        }
    }

    private void validateNoOverlap(
        LocalDate shiftDate,
        String staffName,
        LocalTime startTime,
        LocalTime endTime,
        Long excludeId
    ) {
        boolean overlaps = shiftRepository.findByShiftDateOrderByStartTimeAsc(shiftDate)
            .stream()
            .filter(shift -> sameName(shift.getStaffName(), staffName))
            .filter(shift -> excludeId == null || !shift.getId().equals(excludeId))
            .anyMatch(shift ->
                startTime.isBefore(shift.getEndTime()) && endTime.isAfter(shift.getStartTime())
            );
        if (overlaps) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                staffName + " already has a shift overlapping this time range."
            );
        }
    }

    private void validateAttendanceRequest(StaffAttendanceRequest request) {
        if (request == null || request.getStaffName() == null || request.getStaffName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Staff name is required.");
        }
    }

    private void validateRosterStaff(String staffName) {
        if (!shiftRepository.existsByStaffNameIgnoreCase(staffName)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                staffName + " is not in the staff schedule."
            );
        }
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
        String staffName,
        String startTime,
        String endTime
    ) {
        StaffShiftRequest request = new StaffShiftRequest();
        request.setShiftDate(date);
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
            attendance.getStaffName(),
            attendance.getTimeIn(),
            attendance.getTimeOut(),
            Boolean.TRUE.equals(attendance.getOverridden())
        );
    }
}
