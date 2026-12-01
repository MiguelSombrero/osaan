package com.github.miguelsombrero.osaan.core.openapi;

import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.ResultMatcher;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Holds a controller's actual response against the committed export of its service: the status
 * is declared, the media type is the declared one and the body fits the declared schema.
 */
public final class ExportedContract {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private ExportedContract() {
    }

    /** @param path the path as the export writes it, for example /v1/skills/{skillId} */
    public static ResultMatcher matchesExport(String export, String path) {
        return result -> {
            JsonNode document = JSON.readTree(Files.readString(Path.of(export)));
            String method = result.getRequest().getMethod().toLowerCase();
            MockHttpServletResponse response = result.getResponse();
            String where = method.toUpperCase() + " " + path + " " + response.getStatus() + " in " + export;

            JsonNode declared = document.path("paths").path(path).path(method).path("responses")
                    .path(String.valueOf(response.getStatus()));
            assertThat(declared.isMissingNode()).as("%s is not declared", where).isFalse();
            String body = response.getContentAsString(StandardCharsets.UTF_8);

            if (declared.path("content").isEmpty()) {
                assertThat(body).as("%s declares no body", where).isEmpty();
                return;
            }
            assertThat(response.getContentType()).as("media type of %s", where).isNotNull();
            MediaType actual = MediaType.parseMediaType(response.getContentType());
            String mediaType = actual.getType() + "/" + actual.getSubtype();
            assertThat(declared.path("content").propertyNames()).as("media types of %s", where)
                    .containsExactly(mediaType);
            assertFits(document, declared.path("content").path(mediaType).path("schema"), JSON.readTree(body), where);
        };
    }

    // The part of JSON Schema that these exports use. A field that is not required may be null.
    private static void assertFits(JsonNode document, JsonNode schema, JsonNode value, String where) {
        if (schema.has("$ref")) {
            String name = schema.path("$ref").asString().replace("#/components/schemas/", "");
            JsonNode target = document.path("components").path("schemas").path(name);
            assertThat(target.isMissingNode()).as("schema %s of %s", name, where).isFalse();
            assertFits(document, target, value, where);
            return;
        }
        String type = schema.path("type").asString("");
        switch (type) {
            case "object" -> {
                assertThat(value.isObject()).as("%s is an object: %s", where, value).isTrue();
                for (JsonNode required : schema.path("required")) {
                    assertThat(value.hasNonNull(required.asString()))
                            .as("%s has the required %s", where, required.asString()).isTrue();
                }
                for (Map.Entry<String, JsonNode> field : value.properties()) {
                    JsonNode property = schema.path("properties").path(field.getKey());
                    assertThat(property.isMissingNode()).as("%s declares the field %s", where, field.getKey()).isFalse();
                    if (!field.getValue().isNull()) {
                        assertFits(document, property, field.getValue(), where + "." + field.getKey());
                    }
                }
            }
            case "array" -> {
                assertThat(value.isArray()).as("%s is an array: %s", where, value).isTrue();
                for (JsonNode item : value) {
                    assertFits(document, schema.path("items"), item, where + "[]");
                }
            }
            case "string" -> assertThat(value.isString()).as("%s is a string: %s", where, value).isTrue();
            case "integer" -> assertThat(value.isIntegralNumber()).as("%s is an integer: %s", where, value).isTrue();
            case "number" -> assertThat(value.isNumber()).as("%s is a number: %s", where, value).isTrue();
            case "boolean" -> assertThat(value.isBoolean()).as("%s is a boolean: %s", where, value).isTrue();
            default -> throw new AssertionError(where + " has a schema this check does not know: " + schema);
        }
    }
}
