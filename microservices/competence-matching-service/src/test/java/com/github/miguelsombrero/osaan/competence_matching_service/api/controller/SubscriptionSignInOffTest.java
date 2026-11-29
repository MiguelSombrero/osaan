package com.github.miguelsombrero.osaan.competence_matching_service.api.controller;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.ManageSubscriptionsPort;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

// Sign-in off outside a local run: nobody becomes the seeded user
@SpringJUnitWebConfig(SubscriptionMvcTestConfiguration.class)
@TestPropertySource(properties = "app.auth.disabled=true")
class SubscriptionSignInOffTest {

    @MockitoBean
    private ManageSubscriptionsPort manageSubscriptionsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void theSeededUserExistsOnlyInALocalRun(@Autowired WebApplicationContext context) throws Exception {
        MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build()
                .perform(get("/v1/subscriptions"));

        verifyNoInteractions(manageSubscriptionsPort);
    }
}
