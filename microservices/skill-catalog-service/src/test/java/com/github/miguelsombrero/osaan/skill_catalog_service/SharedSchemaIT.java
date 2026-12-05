package com.github.miguelsombrero.osaan.skill_catalog_service;

import com.github.miguelsombrero.osaan.core.testcontainers.ComposeImages;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;

// The four services share one database. Whichever starts first finds an empty
// public schema; every other finds tables that are not its own.
@SpringBootTest(properties = "management.tracing.export.otlp.enabled=false")
@Import({SharedSchemaIT.DatabaseWithAnotherServicesTable.class, RabbitMqTestcontainersConfiguration.class})
@ActiveProfiles("test")
class SharedSchemaIT {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void startup_schemaHoldsAnotherServicesTable_migratesThisServicesTables() {
        Integer seeded = jdbcTemplate.queryForObject("SELECT count(*) FROM skills", Integer.class);

        assertThat(seeded).isPositive();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class DatabaseWithAnotherServicesTable {

        @Bean
        @ServiceConnection
        PostgreSQLContainer postgresContainer() {
            return new PostgreSQLContainer(ComposeImages.of("postgres"))
                    .withInitScript("another-services-table.sql");
        }
    }
}
