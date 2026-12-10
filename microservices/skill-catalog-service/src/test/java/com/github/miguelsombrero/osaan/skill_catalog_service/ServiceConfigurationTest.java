package com.github.miguelsombrero.osaan.skill_catalog_service;

import com.github.miguelsombrero.osaan.core.config.ServiceConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ServiceConfigurationTest {

    @Test
    void k3d_resolvesTheChartValuesAndSecrets() {
        Environment environment = ServiceConfiguration.loadAsInK3d("skill-catalog-service",
                ServiceConfiguration.databaseSecret(),
                ServiceConfiguration.rabbitMqSecret(),
                Map.of("SPRING_DATA_REDIS_USERNAME", "skill-catalog-service",
                        "SPRING_DATA_REDIS_PASSWORD", "redis-password"));

        assertThat(environment.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://database.test:5432/test-db"
                        + "?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory");
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("test-user");
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("test-password");
        assertThat(environment.getProperty("spring.security.oauth2.resourceserver.jwt.issuer-uri"))
                .isEqualTo("https://keycloak.dev.test/realms/osaan");
        assertThat(environment.getProperty("management.server.port")).isEqualTo("4004");
        assertThat(environment.getProperty("management.opentelemetry.tracing.export.otlp.endpoint"))
                .isEqualTo("http://otel-collector.istio-system:4318/v1/traces");
        assertThat(environment.getProperty("management.tracing.export.otlp.enabled")).isEqualTo("true");
        assertThat(environment.getProperty("server.port")).isEqualTo("8080");
        assertThat(environment.getProperty("app.auth.disabled")).isEqualTo("false");
        assertThat(environment.getProperty("spring.data.redis.host")).isEqualTo("valkey.osaan-dev.svc.cluster.local");
        assertThat(environment.getProperty("spring.data.redis.port")).isEqualTo("6379");
        assertThat(environment.getProperty("spring.data.redis.username")).isEqualTo("skill-catalog-service");
        assertThat(environment.getProperty("spring.data.redis.password")).isEqualTo("redis-password");
        assertThat(environment.getProperty("spring.rabbitmq.host")).isEqualTo("broker.test");
        assertThat(environment.getProperty("spring.rabbitmq.port")).isEqualTo("5673");
        assertThat(environment.getProperty("spring.rabbitmq.username")).isEqualTo("broker-user");
        assertThat(environment.getProperty("spring.rabbitmq.password")).isEqualTo("broker-password");
    }

    @Test
    void chartVariables_areAllReadByTheConfiguration() {
        assertThat(ServiceConfiguration.unreadChartVariables("skill-catalog-service")).isEmpty();
    }

    @Test
    void defaults_chartSetsNothing_suitK3d() {
        Environment environment = ServiceConfiguration.load(Map.of());

        assertThat(environment.getProperty("spring.security.oauth2.resourceserver.jwt.issuer-uri"))
                .isEqualTo("https://keycloak.dev.test/realms/osaan");
        assertThat(environment.getProperty("management.opentelemetry.tracing.export.otlp.endpoint"))
                .isEqualTo("http://otel-collector.istio-system:4318/v1/traces");
        assertThat(environment.getProperty("springdoc.api-docs.enabled")).isEqualTo("false");
        assertThat(environment.getProperty("springdoc.swagger-ui.enabled")).isEqualTo("false");
        assertThat(environment.getProperty("spring.data.redis.host")).isEqualTo("valkey.osaan-dev.svc.cluster.local");
        assertThat(environment.getProperty("spring.rabbitmq.host")).isEqualTo("rabbitmq.osaan-dev.svc.cluster.local");
    }

    @Test
    void localProfile_pointsAtComposeWithSignInOff() {
        Environment environment = ServiceConfiguration.load(Map.of("POSTGRES_PASSWORD", "compose-password"), "local");

        assertThat(environment.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://localhost:5432/postgres");
        assertThat(environment.getProperty("spring.datasource.username")).isEqualTo("postgres");
        assertThat(environment.getProperty("spring.datasource.password")).isEqualTo("compose-password");
        assertThat(environment.getProperty("app.auth.disabled")).isEqualTo("true");
        assertThat(environment.getProperty("spring.security.oauth2.resourceserver.jwt.issuer-uri"))
                .isEqualTo("http://localhost:8080/realms/osaan");
        assertThat(environment.getProperty("server.port")).isEqualTo("8092");
        assertThat(environment.getProperty("management.server.port")).isEqualTo("4002");
        assertThat(environment.getProperty("management.tracing.export.otlp.enabled")).isEqualTo("false");
        assertThat(environment.getProperty("springdoc.api-docs.enabled")).isEqualTo("true");
        assertThat(environment.getProperty("springdoc.swagger-ui.enabled")).isEqualTo("true");
        assertThat(environment.getProperty("spring.data.redis.host")).isEqualTo("localhost");
        assertThat(environment.getProperty("spring.data.redis.password")).isEqualTo("");
        assertThat(environment.getProperty("spring.rabbitmq.host")).isEqualTo("localhost");
        assertThat(environment.getProperty("spring.rabbitmq.port")).isEqualTo("5672");
    }

    @Test
    void localProfile_signInOn_validatesTokensAgainstComposeKeycloak() {
        Environment environment = ServiceConfiguration.load(
                Map.of("POSTGRES_PASSWORD", "compose-password", "APP_AUTH_DISABLED", "false"), "local");

        assertThat(environment.getProperty("app.auth.disabled")).isEqualTo("false");
        assertThat(environment.getProperty("spring.security.oauth2.resourceserver.jwt.issuer-uri"))
                .isEqualTo("http://localhost:8080/realms/osaan");
    }

    @Test
    void managementSettings_areAllOnesSpringBootKnows() {
        assertThat(ServiceConfiguration.unknownManagementSettings()).isEmpty();
    }

    @Test
    void settings_areNotRepeated() {
        assertThat(ServiceConfiguration.repeatedSettings()).isEmpty();
    }

    @Test
    void localProfile_usesOnlyDeclaredPropertyNames() {
        assertThat(ServiceConfiguration.undeclaredLocalSettings()).isEmpty();
    }
}
