package com.citucss.POS.config;

import jakarta.annotation.PostConstruct;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class StaffShiftSchemaMigration {

    private final JdbcTemplate jdbcTemplate;

    public StaffShiftSchemaMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void dropLegacyRoleColumn() {
        try (Connection connection = jdbcTemplate.getDataSource().getConnection();
             ResultSet columns = connection.getMetaData().getColumns(null, null, "staff_shifts", "role")) {
            if (columns.next()) {
                jdbcTemplate.execute("ALTER TABLE staff_shifts DROP COLUMN `role`");
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Failed to migrate staff_shifts schema", ex);
        }
    }
}
