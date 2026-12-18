package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.config;

import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.OAuthFlow;
import io.swagger.v3.oas.annotations.security.OAuthFlows;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.media.JsonSchema;
import io.swagger.v3.oas.models.media.Schema;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;
import java.util.Map;
import java.util.Set;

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
    public GroupedOpenApi competenceApi() {
        return GroupedOpenApi.builder()
                .group("competence-profile")
                .pathsToMatch("/v1/competences/**")
                .addOpenApiCustomizer(openApi -> allowNullEmployee(openApi.getComponents().getSchemas()))
                .build();
    }

    // A user who has not saved a competence has no employee record yet: GET /v1/competences answers
    // "employee": null. An annotation on the record's component would write "type": "null" beside the $ref.
    private static void allowNullEmployee(Map<String, Schema> schemas) {
        Schema<?> employee = (Schema<?>) schemas.get("CompetenceProfile").getProperties().get("employee");
        schemas.get("CompetenceProfile").getProperties().put("employee",
                new JsonSchema().oneOf(List.of(employee, new JsonSchema().types(Set.of("null")))));
    }

    @Bean
    public OpenAPI openApi() {
        return new OpenAPI().info(new Info().title(apiTitle).description(apiDescription).version(apiVersion)
                .contact(new Contact().name(apiContactName))
                .license(new License().name(apiLicenseName).url(apiLicenseUrl))
        );
    }
}
