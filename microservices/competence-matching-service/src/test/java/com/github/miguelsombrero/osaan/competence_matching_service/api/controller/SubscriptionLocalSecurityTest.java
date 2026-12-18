package com.github.miguelsombrero.osaan.competence_matching_service.api.controller;

import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ManageSubscriptionsPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// A local run with sign-in off: reads and writes belong to the seeded user mikko,
// whatever the caller sends
@SpringJUnitWebConfig(SubscriptionMvcTestConfiguration.class)
@ActiveProfiles("local")
@TestPropertySource(properties = "app.auth.disabled=true")
class SubscriptionLocalSecurityTest {

    private static final String SUBSCRIPTIONS = "/v1/subscriptions";
    private static final UUID ID = UUID.fromString("c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8");
    private static final String MIKKO = "a1b2c3d4-0002-4000-a000-000000000002";
    private static final String MIKKOS_EMAIL = "mikko.virtanen@example.com";
    private static final UUID SKILL_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");
    private static final List<SubscriptionCondition> CONDITIONS = List.of(new SubscriptionCondition(SKILL_ID, 3));

    @MockitoBean
    private ManageSubscriptionsPort manageSubscriptionsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void getSubscriptions_localProfile_readsTheSeededUsersSubscriptions(boolean sendsBearer) throws Exception {
        mockMvc.perform(withBearer(get(SUBSCRIPTIONS), sendsBearer)).andExpect(status().isOk());

        verify(manageSubscriptionsPort).getSubscriptions(MIKKO, MIKKOS_EMAIL);
        verifyNoInteractions(jwtDecoder);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void createSubscription_localProfile_savesForTheSeededUser(boolean sendsBearer) throws Exception {
        when(manageSubscriptionsPort.createSubscription(MIKKO, MIKKOS_EMAIL, CONDITIONS))
                .thenReturn(new SubscriptionDetail(
                        new Subscription(ID, MIKKO, MIKKOS_EMAIL, CONDITIONS, Instant.parse("2026-06-19T10:00:00Z")),
                        List.of(new SubscriptionDetail.Condition(SKILL_ID, "Python", 3))));

        mockMvc.perform(withBearer(post(SUBSCRIPTIONS), sendsBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"conditions\":[{\"skillId\":\"" + SKILL_ID + "\",\"minRating\":3}]}"))
                .andExpect(status().isCreated());

        verify(manageSubscriptionsPort).createSubscription(MIKKO, MIKKOS_EMAIL, CONDITIONS);
        verifyNoInteractions(jwtDecoder);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void deleteSubscription_localProfile_deletesTheSeededUsersSubscription(boolean sendsBearer) throws Exception {
        mockMvc.perform(withBearer(delete(SUBSCRIPTIONS + "/" + ID), sendsBearer))
                .andExpect(status().isNoContent());

        verify(manageSubscriptionsPort).deleteSubscription(MIKKO, ID);
        verifyNoInteractions(jwtDecoder);
    }

    private static MockHttpServletRequestBuilder withBearer(MockHttpServletRequestBuilder request, boolean sendsBearer) {
        return sendsBearer ? request.header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token") : request;
    }
}
