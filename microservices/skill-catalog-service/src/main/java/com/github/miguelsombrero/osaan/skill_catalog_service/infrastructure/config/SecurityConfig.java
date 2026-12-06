package com.github.miguelsombrero.osaan.skill_catalog_service.infrastructure.config;

import com.github.miguelsombrero.osaan.core.config.ServiceSecurityConfiguration;
import com.github.miguelsombrero.osaan.core.config.ServiceSecurityConfiguration.AccessRules;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

@Configuration(proxyBeanMethods = false)
@Import(ServiceSecurityConfiguration.class)
public class SecurityConfig {

    @Bean
    AccessRules serviceAccessRules() {
        return new AccessRules(false, auth -> auth
                .requestMatchers("/v1/skills/**").hasRole("USER")
                .requestMatchers("/v1/admin/skills/**").hasRole("ADMIN"));
    }
}
