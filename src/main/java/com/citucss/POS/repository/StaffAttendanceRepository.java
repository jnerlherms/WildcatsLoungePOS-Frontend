package com.citucss.POS.repository;

import com.citucss.POS.entity.StaffAttendance;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffAttendanceRepository extends JpaRepository<StaffAttendance, Long> {
    List<StaffAttendance> findByAttendanceDateOrderByTimeInAsc(LocalDate attendanceDate);

    List<StaffAttendance> findByAttendanceDateBetweenOrderByAttendanceDateDescTimeInDesc(
        LocalDate startDate,
        LocalDate endDate
    );

    List<StaffAttendance> findByAttendanceDateAndTimeOutIsNullOrderByTimeInAsc(LocalDate attendanceDate);
}
