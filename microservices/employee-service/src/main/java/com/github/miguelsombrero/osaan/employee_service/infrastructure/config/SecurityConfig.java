package com.github.miguelsombrero.osaan.employee_service.infrastructure.config;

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
                .requestMatchers("/v1/employees/by-name").hasRole("MANAGER")
                .requestMatchers("/v1/employees/**").hasRole("USER"));
    }
}
