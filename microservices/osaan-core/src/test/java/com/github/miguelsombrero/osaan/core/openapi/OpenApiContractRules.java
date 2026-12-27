package com.github.miguelsombrero.osaan.core.openapi;

import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * What every export of this system promises beyond being a valid OpenAPI document.
 * {@link #violations} lists each broken promise.
 */
public final class OpenApiContractRules {

    static final String PROBLEM_REF = "#/components/schemas/ProblemDetail";

    private static final Set<String> METHODS =
            Set.of("get", "put", "post", "delete", "options", "head", "patch", "trace");

    private OpenApiContractRules() {
    }

    public static List<String> violations(JsonNode document) {
        List<String> violations = new ArrayList<>();
        JsonNode schemes = document.path("components").path("securitySchemes");
        checkSchemes(schemes, violations);

        for (Map.Entry<String, JsonNode> path : document.path("paths").properties()) {
            for (Map.Entry<String, JsonNode> member : path.getValue().properties()) {
                if (METHODS.contains(member.getKey())) {
                    String operation = member.getKey().toUpperCase() + " " + path.getKey();
                    checkSecurity(operation, member.getValue().path("security"), schemes, violations);
                    checkResponses(document, operation, member.getValue().path("responses"), violations);
                }
            }
        }
        return violations;
    }

    private static void checkSchemes(JsonNode schemes, List<String> violations) {
        for (Map.Entry<String, JsonNode> scheme : schemes.properties()) {
            JsonNode value = scheme.getValue();
            // OpenAPI allows these two for type http only
            if (!"http".equals(value.path("type").asString())
                    && (value.has("scheme") || value.has("bearerFormat"))) {
                violations.add("security scheme " + scheme.getKey() + ": scheme and bearerFormat need type http");
            }
        }
    }

    // Every route under /v1 needs a token, so every exported operation says so
    private static void checkSecurity(String operation, JsonNode security, JsonNode schemes, List<String> violations) {
        if (security.isEmpty()) {
            violations.add(operation + ": no security requirement");
        }
        for (JsonNode requirement : security) {
            for (String name : requirement.propertyNames()) {
                if (!schemes.has(name)) {
                    violations.add(operation + ": undeclared security scheme " + name);
                }
            }
        }
    }

    private static void checkResponses(JsonNode document, String operation, JsonNode responses, List<String> violations) {
        for (String required : List.of("401", "403", "500")) {
            if (!responses.has(required)) {
                violations.add(operation + ": " + required + " is not declared");
            }
        }
        for (Map.Entry<String, JsonNode> response : responses.properties()) {
            String where = operation + " " + response.getKey();
            int status = Integer.parseInt(response.getKey());
            JsonNode content = response.getValue().path("content");
            if (status == 204) {
                if (!content.isEmpty()) {
                    violations.add(where + ": a 204 declares a body");
                }
            } else if (status < 400) {
                checkContent(where, content, "application/json", violations);
                checkFields(document, content.path("application/json").path("schema"), where,
                        new java.util.HashSet<>(), violations);
                if (PROBLEM_REF.equals(content.path("application/json").path("schema").path("$ref").asString(""))) {
                    violations.add(where + ": a success is declared as a ProblemDetail");
                }
            } else {
                checkContent(where, content, "application/problem+json", violations);
                String ref = content.path("application/problem+json").path("schema").path("$ref").asString("");
                if (!isProblem(document, ref)) {
                    violations.add(where + ": the schema is not ProblemDetail");
                }
            }
        }
    }

    // A problem may add fields of its own, as long as it keeps everything a ProblemDetail has
    private static boolean isProblem(JsonNode document, String ref) {
        if (PROBLEM_REF.equals(ref)) {
            return true;
        }
        JsonNode schemas = document.path("components").path("schemas");
        JsonNode base = schemas.path("ProblemDetail");
        JsonNode schema = schemas.path(ref.replace("#/components/schemas/", ""));
        return !base.isMissingNode()
                && schema.path("properties").propertyNames().containsAll(base.path("properties").propertyNames())
                && base.path("required").valueStream().allMatch(field -> schema.path("required").valueStream().anyMatch(field::equals));
    }

    private static void checkFields(JsonNode document, JsonNode schema, String where,
                                    Set<String> visited, List<String> violations) {
        String ref = schema.path("$ref").asString("");
        if (ref.startsWith("#/")) {
            if (visited.add(ref)) {
                checkFields(document, document.at(ref.substring(1)), where + " " + ref, visited, violations);
            }
            return;
        }
        if (schema.has("items")) {
            checkFields(document, schema.path("items"), where, visited, violations);
        }
        for (String keyword : List.of("allOf", "oneOf", "anyOf")) {
            for (JsonNode branch : schema.path(keyword)) {
                checkFields(document, branch, where, visited, violations);
            }
        }
        for (Map.Entry<String, JsonNode> field : schema.path("properties").properties()) {
            String name = field.getKey();
            JsonNode property = field.getValue();
            if (!contains(schema.path("required"), name) && !allowsNull(property)) {
                violations.add(where + ": " + name + " is neither required nor nullable");
            }
            checkFields(document, property, where + "." + name, visited, violations);
        }
    }

    private static boolean allowsNull(JsonNode property) {
        if (contains(property.path("type"), "null") || property.path("nullable").asBoolean(false)) {
            return true;
        }
        for (String keyword : List.of("oneOf", "anyOf")) {
            for (JsonNode branch : property.path(keyword)) {
                if ("null".equals(branch.path("type").asString(""))) {
                    return true;
                }
            }
        }
        return false;
    }

    private static boolean contains(JsonNode values, String expected) {
        for (JsonNode value : values) {
            if (expected.equals(value.asString(""))) {
                return true;
            }
        }
        return false;
    }

    private static void checkContent(String where, JsonNode content, String mediaType, List<String> violations) {
        Set<String> declared = Set.copyOf(content.propertyNames());
        if (!declared.equals(Set.of(mediaType))) {
            violations.add(where + ": media types are " + declared + " instead of " + mediaType);
        } else if (content.path(mediaType).path("schema").isMissingNode()) {
            violations.add(where + ": no schema");
        }
    }
}
