package com.github.miguelsombrero.osaan.core.openapi;

import org.springframework.web.client.RestClient;
import tools.jackson.core.util.DefaultIndenter;
import tools.jackson.core.util.DefaultPrettyPrinter;
import tools.jackson.databind.ObjectWriter;
import tools.jackson.databind.cfg.JsonNodeFeature;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

public final class OpenApiExport {

    private static final Path EXPORT_DIRECTORY = Path.of("openapi");
    // No unit tests: some hold responses against the exports being rewritten
    private static final String REGENERATE = "From microservices/, run ./mvnw verify -Dopenapi.rewrite=true "
            + "-Dtest=NoUnitTests -Dsurefire.failIfNoSpecifiedTests=false "
            + "-Dit.test=OpenApiExportIT -Dfailsafe.failIfNoSpecifiedTests=false";
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(JsonNodeFeature.WRITE_PROPERTIES_SORTED)
            .build();
    private static final ObjectWriter SPEC_WRITER = JSON.writer().with(new DefaultPrettyPrinter()
            .withObjectIndenter(new DefaultIndenter("  ", "\n")));

    private OpenApiExport() {
    }

    public static void check(int port, List<String> groups) throws IOException {
        assertThat(groups).as("springdoc groups").isNotEmpty().doesNotHaveDuplicates();
        RestClient client = RestClient.create("http://localhost:" + port);
        boolean rewrite = Boolean.getBoolean("openapi.rewrite");
        if (rewrite) {
            Files.createDirectories(EXPORT_DIRECTORY);
        }

        for (String group : groups) {
            String body = client.get().uri("/v3/api-docs/{group}", group).retrieve().body(String.class);
            ObjectNode document = (ObjectNode) JSON.readTree(body);
            assertThat(document.path("paths").size()).as("documented paths for %s", group).isPositive();
            // Springdoc supplies the address of the random-port HTTP server here.
            document.remove("servers");
            assertThat(OpenApiContractRules.violations(document)).as("contract of %s", group).isEmpty();
            String spec = SPEC_WRITER.writeValueAsString(document) + "\n";

            Path file = EXPORT_DIRECTORY.resolve(group + ".json");
            if (rewrite) {
                Files.writeString(file, spec);
            } else {
                assertThat(file).withFailMessage("Missing OpenAPI export %s. %s", file, REGENERATE).isRegularFile();
                assertThat(Files.readString(file)).as("OpenAPI drift in %s. %s", file, REGENERATE).isEqualTo(spec);
            }
        }

        try (Stream<Path> files = Files.list(EXPORT_DIRECTORY)) {
            List<String> exports = files.map(file -> file.getFileName().toString())
                    .filter(name -> name.endsWith(".json"))
                    .toList();
            assertThat(exports).as("OpenAPI exports (remove files for deleted groups)")
                    .containsExactlyInAnyOrderElementsOf(groups.stream().map(group -> group + ".json").toList());
        }
    }
}
