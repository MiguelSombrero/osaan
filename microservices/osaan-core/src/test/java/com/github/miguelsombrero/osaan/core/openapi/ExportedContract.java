package com.github.miguelsombrero.osaan.core.openapi;

import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.ResultMatcher;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Holds a controller's actual response against the committed export of its service: the status
 * is declared, the media type is the declared one and the body fits the declared schema: types,
 * required and nullable fields, minimum and maximum, and the uuid and date-time formats.
 */
public final class ExportedContract {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Pattern UUID_FORMAT =
            Pattern.compile("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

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
            assertThat(violations(document, declared.path("content").path(mediaType).path("schema"),
                    JSON.readTree(body), where)).as("body of %s", where).isEmpty();
        };
    }

    // The part of JSON Schema that these exports use. A value is null only where the schema says so:
    // a type list with "null", or an alternative of type null. A required field must be present.
    // A oneOf holds when any alternative fits. Formats other than uuid and date-time, and keywords not
    // listed here (lengths, item counts, patterns), are not checked.
    private static List<String> violations(JsonNode document, JsonNode schema, JsonNode value, String where) {
        if (schema.has("$ref")) {
            String name = schema.path("$ref").asString().replace("#/components/schemas/", "");
            JsonNode target = document.path("components").path("schemas").path(name);
            if (target.isMissingNode()) {
                return List.of(where + " refers to the schema " + name + ", which the export lacks");
            }
            return violations(document, target, value, where);
        }
        for (String keyword : List.of("oneOf", "anyOf")) {
            if (schema.has(keyword)) {
                List<String> reasons = new ArrayList<>();
                for (JsonNode alternative : schema.path(keyword)) {
                    List<String> found = violations(document, alternative, value, where);
                    if (found.isEmpty()) {
                        return List.of();
                    }
                    reasons.addAll(found);
                }
                return List.of(where + " matches none of the " + keyword + " alternatives: " + value + " " + reasons);
            }
        }
        List<String> types = new ArrayList<>();
        if (schema.path("type").isArray()) {
            schema.path("type").forEach(type -> types.add(type.asString()));
        } else {
            types.add(schema.path("type").asString(""));
        }
        if (value.isNull()) {
            return types.contains("null") ? List.of() : List.of(where + " is null, which the schema does not allow");
        }
        if (types.equals(List.of("null"))) {
            return List.of(where + " is " + value + ", not null");
        }
        types.remove("null");
        if (types.size() != 1) {
            throw new AssertionError(where + " has a schema this check does not know: " + schema);
        }
        return switch (types.getFirst()) {
            case "object" -> objectViolations(document, schema, value, where);
            case "array" -> {
                if (!value.isArray()) {
                    yield List.of(where + " is not an array: " + value);
                }
                List<String> found = new ArrayList<>();
                for (JsonNode item : value) {
                    found.addAll(violations(document, schema.path("items"), item, where + "[]"));
                }
                yield found;
            }
            case "string" -> value.isString()
                    ? formatViolations(schema.path("format").asString(""), value.asString(), where)
                    : List.of(where + " is not a string: " + value);
            case "integer" -> value.isIntegralNumber()
                    ? rangeViolations(schema, value, where)
                    : List.of(where + " is not an integer: " + value);
            case "number" -> value.isNumber()
                    ? rangeViolations(schema, value, where)
                    : List.of(where + " is not a number: " + value);
            case "boolean" -> value.isBoolean() ? List.<String>of() : List.of(where + " is not a boolean: " + value);
            default -> throw new AssertionError(where + " has a schema this check does not know: " + schema);
        };
    }

    private static List<String> objectViolations(JsonNode document, JsonNode schema, JsonNode value, String where) {
        if (!value.isObject()) {
            return List.of(where + " is not an object: " + value);
        }
        List<String> found = new ArrayList<>();
        for (JsonNode required : schema.path("required")) {
            if (!value.has(required.asString())) {
                found.add(where + " lacks the required " + required.asString());
            }
        }
        for (Map.Entry<String, JsonNode> field : value.properties()) {
            JsonNode property = schema.path("properties").path(field.getKey());
            if (property.isMissingNode()) {
                found.add(where + " declares the field " + field.getKey() + " nowhere");
            } else {
                found.addAll(violations(document, property, field.getValue(), where + "." + field.getKey()));
            }
        }
        return found;
    }

    private static List<String> rangeViolations(JsonNode schema, JsonNode value, String where) {
        List<String> found = new ArrayList<>();
        if (schema.has("minimum") && value.decimalValue().compareTo(schema.path("minimum").decimalValue()) < 0) {
            found.add(where + " is " + value + ", below the minimum " + schema.path("minimum"));
        }
        if (schema.has("maximum") && value.decimalValue().compareTo(schema.path("maximum").decimalValue()) > 0) {
            found.add(where + " is " + value + ", above the maximum " + schema.path("maximum"));
        }
        return found;
    }

    private static List<String> formatViolations(String format, String value, String where) {
        boolean fits = switch (format) {
            case "uuid" -> UUID_FORMAT.matcher(value).matches();
            case "date-time" -> isDateTime(value);
            default -> true;
        };
        return fits ? List.of() : List.of(where + " is " + value + ", which is not a " + format);
    }

    // RFC 3339: a date, a time and an offset, which OffsetDateTime requires too
    private static boolean isDateTime(String value) {
        try {
            OffsetDateTime.parse(value);
            return true;
        } catch (DateTimeParseException e) {
            return false;
        }
    }
}
