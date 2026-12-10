package com.github.miguelsombrero.osaan.competence_matching_service;

import com.github.miguelsombrero.osaan.core.openapi.OpenApiExport;
import org.junit.jupiter.api.Test;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;

import java.io.IOException;
import java.util.List;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "springdoc.api-docs.enabled=true",
        "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan",
        "management.tracing.export.otlp.enabled=false",
        "management.server.port=-1"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class OpenApiExportIT {

    @Test
    void groupedSpecs_matchTheCommittedExports(@LocalServerPort int port, @Autowired List<GroupedOpenApi> groups)
            throws IOException {
        OpenApiExport.check(port, groups.stream().map(GroupedOpenApi::getGroup).toList());
    }
}
