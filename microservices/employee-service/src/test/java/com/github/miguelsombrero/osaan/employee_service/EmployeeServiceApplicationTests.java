package com.github.miguelsombrero.osaan.employee_service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

import static org.assertj.core.api.Assertions.assertThat;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "springdoc.api-docs.enabled=true",
        "management.server.port=0"
})
class EmployeeServiceApplicationTests {

    @LocalServerPort
    private int port;

    @Test
    void openApiDocumentsEmployeeEndpoints() {
        JsonNode document = RestClient.create("http://localhost:" + port)
                .get().uri("/v3/api-docs").retrieve().body(JsonNode.class);

        assertThat(document).isNotNull();
        assertThat(document.at("/info/title").asString()).isEqualTo("Employee Service API");
        JsonNode employees = document.path("paths").path("/v1/employees");
        assertThat(employees.has("get")).isTrue();
        assertThat(employees.has("post")).isTrue();
    }
}
