package com.github.miguelsombrero.osaan.competence_matching_service;

import com.github.miguelsombrero.osaan.core.testcontainers.ComposeImages;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.rabbitmq.RabbitMQContainer;

@TestConfiguration(proxyBeanMethods = false)
public class RabbitMqTestcontainersConfiguration {
    @Bean
    @ServiceConnection
    RabbitMQContainer rabbitMqContainer() {
        return new RabbitMQContainer(ComposeImages.of("rabbitmq"));
    }
}
