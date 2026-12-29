package com.github.miguelsombrero.osaan.core.openapi;

import com.github.miguelsombrero.osaan.core.exception.UnknownSkillException;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.JsonSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import org.springdoc.core.customizers.GlobalOpenApiCustomizer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;
import java.util.TreeMap;

/**
 * Documents the errors every service answers the same way: each error response is a
 * ProblemDetail, any operation can answer 500, and a protected one 401 and 403. A controller
 * declares only the other statuses it can answer.
 */
@Component
class ErrorContractCustomizer implements GlobalOpenApiCustomizer {

    private static final String SCHEMA = "ProblemDetail";

    @Override
    public void customise(OpenAPI openApi) {
        if (openApi.getComponents() == null) {
            openApi.setComponents(new Components());
        }
        openApi.getComponents().addSchemas(SCHEMA, problemDetail());
        openApi.getPaths().values().stream()
                .flatMap(path -> path.readOperations().stream())
                .forEach(operation -> describeErrors(operation, openApi.getComponents()));
    }

    private void describeErrors(Operation operation, Components components) {
        ApiResponses responses = operation.getResponses();
        if (operation.getSecurity() != null && !operation.getSecurity().isEmpty()) {
            add(responses, HttpStatus.UNAUTHORIZED);
            add(responses, HttpStatus.FORBIDDEN);
        }
        add(responses, HttpStatus.INTERNAL_SERVER_ERROR);
        responses.forEach((code, response) -> {
            if (Integer.parseInt(code) >= 400) {
                String schema = SCHEMA;
                if (response.getDescription() != null && response.getDescription().contains(UnknownSkillException.TYPE)) {
                    schema = "UnknownSkillProblem";
                    components.addSchemas(schema, problemDetail().addProperty("missingSkillIds",
                            new ArraySchema().items(field("string", "uuid"))));
                }
                response.setContent(new Content().addMediaType(MediaType.APPLICATION_PROBLEM_JSON_VALUE,
                        new io.swagger.v3.oas.models.media.MediaType()
                                .schema(new JsonSchema().$ref("#/components/schemas/" + schema))));
            }
        });
        // A stable order for the exports
        ApiResponses sorted = new ApiResponses();
        new TreeMap<>(responses).forEach(sorted::addApiResponse);
        operation.setResponses(sorted);
    }

    private void add(ApiResponses responses, HttpStatus status) {
        String code = String.valueOf(status.value());
        if (!responses.containsKey(code)) {
            responses.addApiResponse(code, new ApiResponse().description(status.getReasonPhrase()));
        }
    }

    private static Schema<?> problemDetail() {
        Schema<?> schema = new JsonSchema().description("An error, as RFC 9457 problem details");
        schema.addType("object");
        schema.addProperty("type", field("string", "uri-reference"));
        schema.addProperty("title", field("string", null));
        schema.addProperty("status", field("integer", "int32"));
        schema.addProperty("detail", field("string", null));
        schema.addProperty("instance", field("string", "uri-reference"));
        schema.addProperty("timestamp", field("string", "date-time"));
        schema.setRequired(List.of("title", "status"));
        return schema;
    }

    private static Schema<?> field(String type, String format) {
        Schema<?> schema = new JsonSchema().format(format);
        schema.setTypes(Set.of(type));
        return schema;
    }
}
