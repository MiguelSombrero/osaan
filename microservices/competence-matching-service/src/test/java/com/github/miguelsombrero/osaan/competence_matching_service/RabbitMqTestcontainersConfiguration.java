package com.github.miguelsombrero.osaan.competence_matching_service;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.rabbitmq.RabbitMQContainer;

@TestConfiguration(proxyBeanMethods = false)
public class RabbitMqTestcontainersConfiguration {

    // The version k3d runs, see environments/osaan-dev/platform/rabbitmq/rabbitmq.yaml
    @Bean
    @ServiceConnection
    RabbitMQContainer rabbitMqContainer() {
        return new RabbitMQContainer("rabbitmq:4.4.1-management");
    }
}
