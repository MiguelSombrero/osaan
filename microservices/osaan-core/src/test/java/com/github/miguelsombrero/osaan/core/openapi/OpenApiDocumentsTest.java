package com.github.miguelsombrero.osaan.core.openapi;

import io.swagger.v3.parser.OpenAPIV3Parser;
import io.swagger.v3.parser.core.models.ParseOptions;
import io.swagger.v3.parser.core.models.SwaggerParseResult;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

// Validates every service's committed export here, not in the OpenApiExportIT classes that keep
// them current: swagger-parser needs swagger-core 2 and cannot share a classpath with springdoc.
class OpenApiDocumentsTest {

    private static final Path SERVICES = Path.of("..");

    @Test
    void committedExports_areValidOpenApiDocuments() throws IOException {
        List<Path> exports = committedExports();
        assertThat(exports).extracting(path -> SERVICES.relativize(path).toString()).contains(
                "competence-matching-service/openapi/subscriptions.json",
                "competence-profile-service/openapi/competence-profile.json",
                "employee-service/openapi/public.json",
                "project-service/openapi/projects.json",
                "skill-catalog-service/openapi/admin.json",
                "skill-catalog-service/openapi/public.json");

        for (Path export : exports) {
            assertThat(problems(Files.readString(export))).as("%s", export).isEmpty();
        }
    }

    @Test
    void document_missingSchema_isRejected() {
        String document = """
                {"openapi": "3.1.0", "info": {"title": "t", "version": "1"},
                 "paths": {"/a": {"get": {"responses": {"200": {"description": "OK",
                   "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Missing"}}}}}}}}}
                """;

        assertThat(problems(document)).anyMatch(message -> message.contains("Missing"));
    }

    private static List<String> problems(String document) {
        SwaggerParseResult result = new OpenAPIV3Parser().readContents(document, null, new ParseOptions());
        List<String> problems = new ArrayList<>(result.getMessages());
        if (result.getOpenAPI() == null) {
            problems.add("not parsed as an OpenAPI document");
        }
        return problems;
    }

    private static List<Path> committedExports() throws IOException {
        List<Path> exports = new ArrayList<>();
        try (Stream<Path> modules = Files.list(SERVICES)) {
            for (Path directory : modules.map(module -> module.resolve("openapi")).filter(Files::isDirectory).toList()) {
                try (Stream<Path> files = Files.list(directory)) {
                    files.filter(file -> file.toString().endsWith(".json")).forEach(exports::add);
                }
            }
        }
        return exports;
    }
}
