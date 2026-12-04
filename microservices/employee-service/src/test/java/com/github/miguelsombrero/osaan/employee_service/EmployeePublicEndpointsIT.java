package com.github.miguelsombrero.osaan.employee_service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalManagementPort;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "springdoc.api-docs.enabled=true",
        "springdoc.swagger-ui.enabled=true",
        "management.tracing.sampling.probability=0",
        "management.server.port=0"
})
class EmployeePublicEndpointsIT {

    @LocalServerPort
    private int port;

    @LocalManagementPort
    private int managementPort;

    @Test
    void swaggerUi_withoutToken_isServed() {
        String html = RestClient.create("http://localhost:" + port)
                .get().uri("/swagger-ui/index.html").retrieve().body(String.class);

        assertThat(html).contains("Swagger UI");
    }

    @Test
    void actuatorHealth_withoutToken_isServed() {
        JsonNode health = RestClient.create("http://localhost:" + managementPort)
                .get().uri("/actuator/health").retrieve().body(JsonNode.class);

        assertThat(health).isNotNull();
        assertThat(health.path("status").asString()).isEqualTo("UP");
    }
}
