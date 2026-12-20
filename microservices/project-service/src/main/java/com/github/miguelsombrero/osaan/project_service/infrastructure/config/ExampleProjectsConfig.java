package com.github.miguelsombrero.osaan.project_service.infrastructure.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Map;

@Configuration(proxyBeanMethods = false)
public class ExampleProjectsConfig {

    /**
     * V3 names the owners by their subjects in the dev realm, where local runs and dev sign in. No new
     * setting says where to seed: the realm in the issuer, which every environment already sets, does.
     */
    @Bean
    FlywayConfigurationCustomizer exampleProjects(
            @Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri}") String issuer) {
        boolean seed = issuer.endsWith("/realms/osaan");
        return flyway -> flyway.placeholders(Map.of("seed_examples", String.valueOf(seed)));
    }
}
