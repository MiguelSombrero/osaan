package com.github.miguelsombrero.osaan.project_service.infrastructure.config;

import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.OAuthFlow;
import io.swagger.v3.oas.annotations.security.OAuthFlows;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;
import java.util.List;

@Configuration
@SecurityScheme(
        name = "bearer",
        type = SecuritySchemeType.OAUTH2,
        flows = @OAuthFlows(
                authorizationCode = @OAuthFlow(
                        authorizationUrl = "${api.security.oauth2.authorization-url}",
                        tokenUrl = "${api.security.oauth2.token-url}"
                )
        )
)
public class OpenApiConfig {

    private final String apiVersion;
    private final String apiTitle;
    private final String apiDescription;
    private final String apiLicenseName;
    private final String apiLicenseUrl;
    private final String apiContactName;

    public OpenApiConfig(
            @Value("${api.version}") String apiVersion,
            @Value("${api.title}") String apiTitle,
            @Value("${api.description}") String apiDescription,
            @Value("${api.license.name}") String apiLicenseName,
            @Value("${api.license.url}") String apiLicenseUrl,
            @Value("${api.contact.name}") String apiContactName
    ) {
        this.apiVersion = apiVersion;
        this.apiTitle = apiTitle;
        this.apiDescription = apiDescription;
        this.apiLicenseName = apiLicenseName;
        this.apiLicenseUrl = apiLicenseUrl;
        this.apiContactName = apiContactName;
    }

    @Bean
    public GroupedOpenApi projectsApi() {
        return GroupedOpenApi.builder()
                .group("projects")
                .pathsToMatch("/v1/projects/**", "/v1/availability/**")
                .addOpenApiCustomizer(OpenApiConfig::describeTeamRefusals)
                .build();
    }

    /** A refused team names people, which the ProblemDetail osaan-core documents for every error has no field for. */
    private static void describeTeamRefusals(OpenAPI openApi) {
        Schema<?> refusal = new ObjectSchema()
                .addProperty("employeeId", new StringSchema().format("uuid"))
                .addProperty("problem", new StringSchema())
                .addProperty("free", new IntegerSchema().minimum(BigDecimal.ZERO).maximum(BigDecimal.valueOf(100)))
                .required(List.of("employeeId", "problem", "free"));
        Schema<?> problem = new ObjectSchema();
        Schema<?> base = openApi.getComponents().getSchemas().get("ProblemDetail");
        base.getProperties().forEach(problem::addProperty);
        problem.addProperty("refusals", new ArraySchema().items(new Schema<>().$ref("#/components/schemas/TeamRefusal")));
        problem.setRequired(base.getRequired());
        openApi.getComponents().addSchemas("TeamRefusal", refusal).addSchemas("TeamRefusalProblem", problem);
        openApi.getPaths().get("/v1/projects/{projectId}/members/team").getPost().getResponses().get("409")
                .setContent(new Content().addMediaType(org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON_VALUE,
                        new MediaType().schema(new Schema<>().$ref("#/components/schemas/TeamRefusalProblem"))));
    }

    @Bean
    public OpenAPI openApi() {
        return new OpenAPI().info(new Info().title(apiTitle).description(apiDescription).version(apiVersion)
                .contact(new Contact().name(apiContactName))
                .license(new License().name(apiLicenseName).url(apiLicenseUrl))
        );
    }
}
