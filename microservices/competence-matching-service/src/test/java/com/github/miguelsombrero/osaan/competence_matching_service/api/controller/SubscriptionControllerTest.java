package com.github.miguelsombrero.osaan.competence_matching_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.UnknownSkillException;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ManageSubscriptionsPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(SubscriptionMvcTestConfiguration.class)
class SubscriptionControllerTest {

    private static final String EXPORT = "openapi/subscriptions.json";
    private static final String SUBSCRIPTIONS = "/v1/subscriptions";
    private static final String USER_ID = "11111111-2222-3333-4444-555555555555";
    private static final String EMAIL = "anna.korhonen@example.com";
    private static final UUID SUB_ID = UUID.fromString("c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8");
    private static final UUID SKILL_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");
    private static final UUID DOCKER_ID = UUID.fromString("7c3f9a10-5b2e-4d86-b1a4-0e9d6c8f2a53");
    private static final List<SubscriptionCondition> CONDITIONS = List.of(
            new SubscriptionCondition(SKILL_ID, 3), new SubscriptionCondition(DOCKER_ID, 4));
    private static final SubscriptionDetail SUBSCRIPTION = new SubscriptionDetail(
            new Subscription(SUB_ID, USER_ID, EMAIL, CONDITIONS, Instant.parse("2026-06-19T10:00:00Z")),
            List.of(new SubscriptionDetail.Condition(SKILL_ID, "Python", 3),
                    new SubscriptionDetail.Condition(DOCKER_ID, "Docker", 4)));
    private static final String VALID_BODY = """
            {"conditions":[{"skillId":"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12","minRating":3},\
            {"skillId":"7c3f9a10-5b2e-4d86-b1a4-0e9d6c8f2a53","minRating":4}]}
            """;

    @MockitoBean
    private ManageSubscriptionsPort manageSubscriptionsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        Jwt token = Jwt.withTokenValue("controller-token")
                .header("alg", "RS256")
                .subject(USER_ID)
                .claim("email", EMAIL)
                .claim("realm_access", Map.of("roles", List.of("MANAGER")))
                .build();
        when(jwtDecoder.decode(token.getTokenValue())).thenReturn(token);

        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + token.getTokenValue()))
                .build();
    }

    @Test
    void getSubscriptions_returnsListForAuthenticatedUser() throws Exception {
        when(manageSubscriptionsPort.getSubscriptions(USER_ID, EMAIL)).thenReturn(List.of(SUBSCRIPTION));

        mockMvc.perform(get(SUBSCRIPTIONS))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS))
                .andExpect(jsonPath("$[0].id").value(SUB_ID.toString()))
                .andExpect(jsonPath("$[0].userId").value(USER_ID))
                .andExpect(jsonPath("$[0].email").value(EMAIL))
                .andExpect(jsonPath("$[0].conditions[0].skillId").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$[0].conditions[0].skillName").value("Python"))
                .andExpect(jsonPath("$[0].conditions[0].minRating").value(3))
                .andExpect(jsonPath("$[0].conditions[1].skillName").value("Docker"))
                .andExpect(jsonPath("$[0].conditions[1].minRating").value(4));
    }

    @Test
    void createSubscription_validBody_returns201WithLocationHeader() throws Exception {
        when(manageSubscriptionsPort.createSubscription(USER_ID, EMAIL, CONDITIONS)).thenReturn(SUBSCRIPTION);

        mockMvc.perform(post(SUBSCRIPTIONS).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS))
                .andExpect(header().string(HttpHeaders.LOCATION, SUBSCRIPTIONS + "/" + SUB_ID))
                .andExpect(jsonPath("$.id").value(SUB_ID.toString()))
                .andExpect(jsonPath("$.conditions[0].skillId").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$.conditions[1].skillName").value("Docker"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{}",
            "{\"conditions\":null}",
            "{\"conditions\":[]}",
            "{\"conditions\":[null]}",
            "{\"conditions\":[{\"minRating\":3}]}",
            "{\"conditions\":[{\"skillId\":null,\"minRating\":3}]}",
            "{\"conditions\":[{\"skillId\":\"python\",\"minRating\":3}]}",
            "{\"conditions\":[{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":0}]}",
            "{\"conditions\":[{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":6}]}",
            "{\"conditions\":[{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\"}]}",
            // Six conditions
            "{\"conditions\":[{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":3},"
                    + "{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":3},"
                    + "{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":3},"
                    + "{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":3},"
                    + "{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":3},"
                    + "{\"skillId\":\"e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12\",\"minRating\":3}]}",
            "{"
    })
    void createSubscription_invalidBody_returns400BeforeCallingService(String body) throws Exception {
        mockMvc.perform(post(SUBSCRIPTIONS).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS));

        verifyNoInteractions(manageSubscriptionsPort);
    }

    @Test
    void createSubscription_catalogUnavailable_returns503() throws Exception {
        when(manageSubscriptionsPort.createSubscription(USER_ID, EMAIL, CONDITIONS))
                .thenThrow(new com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException("Catalog offline"));

        mockMvc.perform(post(SUBSCRIPTIONS).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isServiceUnavailable())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS));
    }

    @Test
    void createSubscription_missingSkill_returns404() throws Exception {
        when(manageSubscriptionsPort.createSubscription(USER_ID, EMAIL, CONDITIONS))
                .thenThrow(new UnknownSkillException(List.of(SKILL_ID)));

        mockMvc.perform(post(SUBSCRIPTIONS).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:unknown-skill"))
                .andExpect(jsonPath("$.missingSkillIds[0]").value(SKILL_ID.toString()))
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS));
    }

    @Test
    void deleteSubscription_existingForUser_returns204() throws Exception {
        mockMvc.perform(delete(SUBSCRIPTIONS + "/{id}", SUB_ID))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS + "/{id}"));

        verify(manageSubscriptionsPort).deleteSubscription(USER_ID, SUB_ID);
    }

    @Test
    void deleteSubscription_notOwnedOrMissing_returns404() throws Exception {
        doThrow(new ResourceNotFoundException("Subscription not found"))
                .when(manageSubscriptionsPort).deleteSubscription(USER_ID, SUB_ID);

        mockMvc.perform(delete(SUBSCRIPTIONS + "/{id}", SUB_ID))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS + "/{id}"))
                .andExpect(jsonPath("$.detail").value("Subscription not found"));
    }

    @Test
    void deleteSubscription_invalidUuid_returns400() throws Exception {
        mockMvc.perform(delete(SUBSCRIPTIONS + "/not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS + "/{id}"));

        verifyNoInteractions(manageSubscriptionsPort);
    }

    @Test
    void getSubscriptions_unexpectedFailure_returns500ProblemDetail() throws Exception {
        when(manageSubscriptionsPort.getSubscriptions(USER_ID, EMAIL)).thenThrow(new IllegalStateException("boom"));

        mockMvc.perform(get(SUBSCRIPTIONS))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(EXPORT, SUBSCRIPTIONS));
    }
}
