package com.github.miguelsombrero.osaan.core.openapi;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MvcResult;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ExportedContractTest {

    private static final String THING = """
            {"type": "object", "required": ["id"], "properties": {
              "id": {"type": "string", "format": "uuid"},
              "note": {"type": "string"},
              "rating": {"type": "integer", "format": "int32", "minimum": 1, "maximum": 5},
              "owner": {"type": ["string", "null"]},
              "employee": {"oneOf": [{"$ref": "#/components/schemas/Employee"}, {"type": "null"}]},
              "createdAt": {"type": "string", "format": "date-time"},
              "next": {"type": "string", "format": "uri-reference"},
              "tags": {"type": "array", "items": {"type": "string"}}}}""";

    private static final String EMPLOYEE = """
            {"type": "object", "properties": {"name": {"type": "string"}}}""";

    private static final String ID = "5b0d5a4e-6d0b-4f0e-9a3f-1d2c3b4a5f60";

    @TempDir
    Path directory;

    @Test
    void body_optionalAndNullableValues_fitTheSchema() {
        assertFits("{\"id\": \"" + ID + "\"}");
        assertFits("{\"id\": \"" + ID + "\", \"owner\": null, \"employee\": null}");
        assertFits("{\"id\": \"" + ID + "\", \"owner\": \"anna\", \"employee\": {\"name\": \"Anna\"}}");
        assertFits("{\"id\": \"" + ID + "\", \"rating\": 1}");
        assertFits("{\"id\": \"" + ID + "\", \"rating\": 5}");
        assertFits("{\"id\": \"" + ID.toUpperCase() + "\", \"createdAt\": \"2026-12-18T10:15:30Z\"}");
        assertFits("{\"id\": \"" + ID + "\", \"createdAt\": \"2026-12-18T10:15:30.123456+02:00\"}");
        assertFits("{\"id\": \"" + ID + "\", \"next\": \"/v1/things?page=2\", \"tags\": []}");
    }

    // Each row breaks a body that fits, in one place
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            {"id": null}                                          | .id is null
            {"note": "x"}                                         | lacks the required id
            {"id": "ID", "note": null}                            | note is null
            {"id": "ID", "tags": [null]}                          | tags[] is null
            {"id": "ID", "employee": {"name": null}}              | employee.name is null
            {"id": "ID", "rating": 0}                             | .rating is 0, below the minimum 1
            {"id": "ID", "rating": 6}                             | .rating is 6, above the maximum 5
            {"id": "ID", "rating": 1.5}                           | .rating is not an integer
            {"id": "not-a-uuid"}                                  | not a uuid
            {"id": "5b0d5a4e6d0b4f0e9a3f1d2c3b4a5f60"}           | not a uuid
            {"id": "ID", "createdAt": "2026-12-18"}               | not a date-time
            {"id": "ID", "createdAt": "2026-12-18T10:15:30"}      | not a date-time
            {"id": "ID", "createdAt": "yesterday"}                | not a date-time
            {"id": "ID", "owner": 3}                              | .owner is not a string
            {"id": "ID", "employee": 3}                           | matches none of the oneOf
            {"id": "ID", "unknown": 1}                            | declares the field unknown
            {"id": "ID", "tags": "x"}                             | .tags is not an array
            """)
    void body_breakingTheSchema_isRejected(String body, String expected) {
        assertRejected(body.replace("ID", ID), expected);
    }

    @Test
    void response_undeclaredStatusOrMediaType_isRejected() {
        assertThatThrownBy(() -> match(200, "text/plain", "x", "{\"type\": \"string\"}"))
                .hasMessageContaining("media types");
        assertThatThrownBy(() -> match(404, "application/json", "{}", THING))
                .hasMessageContaining("is not declared");
    }

    private void assertFits(String body) {
        assertThatCode(() -> match(200, "application/json", body, THING)).as(body).doesNotThrowAnyException();
    }

    private void assertRejected(String body, String expected) {
        assertThatThrownBy(() -> match(200, "application/json", body, THING)).as(body)
                .isInstanceOf(AssertionError.class).hasMessageContaining(expected);
    }

    private void match(int status, String contentType, String body, String schema) throws Exception {
        Path export = directory.resolve("export.json");
        Files.writeString(export, """
                {"openapi": "3.1.0", "paths": {"/v1/things": {"get": {"responses": {"200": {"description": "OK",
                  "content": {"application/json": {"schema": %s}}}}}}},
                 "components": {"schemas": {"Employee": %s}}}""".formatted(schema, EMPLOYEE));
        MockHttpServletResponse response = new MockHttpServletResponse();
        response.setStatus(status);
        response.setContentType(contentType);
        response.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
        MvcResult result = mock(MvcResult.class);
        when(result.getRequest()).thenReturn(new MockHttpServletRequest("GET", "/v1/things"));
        when(result.getResponse()).thenReturn(response);

        ExportedContract.matchesExport(export.toString(), "/v1/things").match(result);
    }
}
