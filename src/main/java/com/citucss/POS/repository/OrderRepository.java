package com.citucss.POS.repository;

import com.citucss.POS.entity.Order;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findAllByOrderByCreatedAtDesc();
    List<Order> findByStatusOrderByCreatedAtAsc(String status);
    List<Order> findByStatusInOrderByCreatedAtAsc(List<String> statuses);
    Page<Order> findAllByOrderByCreatedAtDesc(Pageable pageable);
    List<Order> findByStatusAndCreatedAtBefore(String status, LocalDateTime cutoff);
    List<Order> findByCreatedAtBetween(LocalDateTime start, LocalDateTime end);
    long countByStatus(String status);
    long countByStatusIn(List<String> statuses);
    long countByStatusAndCompletedAtBetween(String status, LocalDateTime start, LocalDateTime end);
    long countByStatusAndClientId(String status, String clientId);
    long countByStatusAndCustomerNameIgnoreCase(String status, String customerName);
    boolean existsByClientIdAndCreatedAtAfter(String clientId, LocalDateTime cutoff);

    @Query("""
        select coalesce(sum(o.totalAmount), 0)
        from Order o
        where o.status in :statuses
          and coalesce(o.paidAt, o.createdAt) between :start and :end
    """)
    BigDecimal sumCollectedSales(
        @Param("statuses") List<String> statuses,
        @Param("start") LocalDateTime start,
        @Param("end") LocalDateTime end
    );
}
