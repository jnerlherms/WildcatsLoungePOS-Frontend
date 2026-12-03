package com.citucss.POS.repository;

import com.citucss.POS.entity.StaffShift;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffShiftRepository extends JpaRepository<StaffShift, Long> {
    List<StaffShift> findByShiftDateOrderByRoleAscStartTimeAsc(LocalDate shiftDate);

    List<StaffShift> findByShiftDateBetweenOrderByShiftDateAscRoleAscStartTimeAsc(
        LocalDate startDate,
        LocalDate endDate
    );

    List<StaffShift> findByShiftDateAndRoleOrderByStartTimeAsc(LocalDate shiftDate, String role);

    List<StaffShift> findByShiftDateAndStaffNameIgnoreCase(LocalDate shiftDate, String staffName);

    List<StaffShift> findByStaffNameIgnoreCase(String staffName);

    boolean existsByStaffNameIgnoreCaseAndRole(String staffName, String role);
}
