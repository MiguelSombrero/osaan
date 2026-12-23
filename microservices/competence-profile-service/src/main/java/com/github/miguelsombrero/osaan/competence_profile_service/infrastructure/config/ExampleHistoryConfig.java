package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Map;

@Configuration(proxyBeanMethods = false)
public class ExampleHistoryConfig {

    /** Examples for local runs and dev only: the realm in the issuer, which every environment sets, tells. */
    @Bean
    FlywayConfigurationCustomizer exampleHistory(
            @Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri}") String issuer) {
        boolean seed = issuer.endsWith("/realms/osaan");
        return flyway -> flyway.placeholders(Map.of("seed_examples", String.valueOf(seed)));
    }
}
