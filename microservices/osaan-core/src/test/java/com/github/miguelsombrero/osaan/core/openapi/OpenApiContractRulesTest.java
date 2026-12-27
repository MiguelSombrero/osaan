package com.github.miguelsombrero.osaan.core.openapi;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class OpenApiContractRulesTest {

    private static final String PROBLEM = """
            {"description": "d", "content": {"application/problem+json": {
              "schema": {"$ref": "#/components/schemas/ProblemDetail"}}}}""";

    private static final String VALID = """
            {"components": {"securitySchemes": {"bearer": {"type": "oauth2", "flows": {}}}},
             "paths": {"/v1/things": {"get": {"security": [{"bearer": []}], "responses": {
               "200": {"description": "OK", "content": {"application/json": {"schema": {"type": "string"}}}},
               "204": {"description": "No Content"},
               "401": %s, "403": %s, "500": %s}}}}}
            """.formatted(PROBLEM, PROBLEM, PROBLEM);

    @Test
    void violations_documentKeepsThePromises_returnsNone() {
        assertThat(violations(VALID)).isEmpty();
    }

    // Each row breaks the valid document in one place
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            "type": "oauth2"                       | "type": "oauth2", "scheme": "bearer"      | need type http
            "security": [{"bearer": []}]           | "security": []                            | no security requirement
            "security": [{"bearer": []}]           | "security": [{"other": []}]               | undeclared security scheme
            "401":                                 | "418":                                    | 401 is not declared
            "403":                                 | "418":                                    | 403 is not declared
            "content": {"application/json"         | "content": {"*/*"                         | instead of application/json
            "content": {"application/problem+json" | "content": {"application/json"            | instead of application/problem+json
            "$ref": "#/components/schemas/ProblemDetail" | "type": "string"                    | the schema is not ProblemDetail
            "schema": {"type": "string"}           | "schema": {"$ref": "#/components/schemas/ProblemDetail"} | a success is declared as a ProblemDetail
            "description": "No Content"            | "description": "x", "content": {"application/json": {}} | a 204 declares a body
            """)
    void violations_brokenPromise_reportsIt(String from, String to, String expected) {
        assertThat(VALID).contains(from);

        assertThat(violations(VALID.replace(from, to))).anyMatch(violation -> violation.contains(expected));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            "title": {}, "extra": {} | false
            "extra": {}              | true
            """)
    void violations_errorWithItsOwnSchema_mustKeepEveryProblemDetailField(String properties, boolean reported) {
        String document = VALID
                .replaceFirst("\\{\"components\": \\{", """
                        {"components": {"schemas": {
                          "ProblemDetail": {"properties": {"title": {}}, "required": ["title"]},
                          "Wider": {"properties": {%s}, "required": ["title"]}},
                        """.formatted(properties))
                .replace("\"500\": " + PROBLEM, "\"500\": " + PROBLEM.replace("ProblemDetail", "Wider"));

        assertThat(violations(document).stream().anyMatch(violation -> violation.contains("not ProblemDetail")))
                .isEqualTo(reported);
    }

    @Test
    void violations_unmarkedResponseField_reportsField() {
        String document = VALID.replace("\"type\": \"string\"", """
                "type": "object", "properties": {"skillName": {"type": "string"}}
                """);

        assertThat(violations(document)).anyMatch(message -> message.contains("skillName"));
    }

    @Test
    void violations_nullableResponseField_acceptsNullAlternative() {
        String document = VALID.replace("\"type\": \"string\"", """
                "type": "object", "properties": {"employee": {"oneOf": [{"type": "object"}, {"type": "null"}]}}
                """);

        assertThat(violations(document)).isEmpty();
    }

    private static List<String> violations(String document) {
        return OpenApiContractRules.violations(JsonMapper.builder().build().readTree(document));
    }
}
