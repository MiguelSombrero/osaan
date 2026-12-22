package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.config;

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
        return new AccessRules(true, auth -> auth
                .requestMatchers("/v1/competences/search", "/v1/competences/employees", "/v1/competences/holders").hasRole("MANAGER")
                .requestMatchers("/v1/competences/**").hasRole("USER"));
    }
}
