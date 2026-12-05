package com.citucss.POS.config;

import jakarta.annotation.PostConstruct;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Roles no longer exist on attendance or schedule records, so the legacy
 * role columns must be removed. Hibernate's schema update does not drop
 * columns, and leaving them as NOT NULL would break inserts.
 */
@Component
public class StaffShiftSchemaMigration {

    private final JdbcTemplate jdbcTemplate;

    public StaffShiftSchemaMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void dropLegacyRoleColumns() {
        dropColumnIfExists("staff_shifts", "role");
        dropColumnIfExists("staff_shifts", "staff_role");
        dropColumnIfExists("staff_attendance", "staff_role");
    }

    private void dropColumnIfExists(String table, String column) {
        try (Connection connection = jdbcTemplate.getDataSource().getConnection();
             ResultSet columns = connection.getMetaData().getColumns(null, null, table, column)) {
            if (columns.next()) {
                jdbcTemplate.execute(
                    "ALTER TABLE `" + table + "` DROP COLUMN `" + column + "`"
                );
            }
        } catch (SQLException ex) {
            throw new IllegalStateException(
                "Failed to migrate " + table + "." + column + " schema",
                ex
            );
        }
    }
}
