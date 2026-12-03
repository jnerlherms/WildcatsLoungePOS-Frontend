package com.citucss.POS.repository;

import com.citucss.POS.entity.VoidTicket;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VoidTicketRepository extends JpaRepository<VoidTicket, Long> {
    List<VoidTicket> findAllByOrderByRequestedAtDesc();
    List<VoidTicket> findByStatusOrderByRequestedAtDesc(String status);
    Optional<VoidTicket> findFirstByOrderIdAndStatus(Long orderId, String status);
}
