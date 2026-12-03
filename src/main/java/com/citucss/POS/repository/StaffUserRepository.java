package com.citucss.POS.repository;

import com.citucss.POS.entity.StaffUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffUserRepository extends JpaRepository<StaffUser, Long> {
    Optional<StaffUser> findByNameIgnoreCase(String name);
}
