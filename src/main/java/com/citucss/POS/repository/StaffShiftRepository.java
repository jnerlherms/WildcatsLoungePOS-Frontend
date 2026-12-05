package com.citucss.POS.repository;

import com.citucss.POS.entity.StaffShift;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffShiftRepository extends JpaRepository<StaffShift, Long> {
    List<StaffShift> findByShiftDateOrderByStartTimeAsc(LocalDate shiftDate);

    List<StaffShift> findByShiftDateBetweenOrderByShiftDateAscStartTimeAsc(
        LocalDate startDate,
        LocalDate endDate
    );

    List<StaffShift> findByShiftDateAndStaffNameIgnoreCase(LocalDate shiftDate, String staffName);

    boolean existsByStaffNameIgnoreCase(String staffName);
}
