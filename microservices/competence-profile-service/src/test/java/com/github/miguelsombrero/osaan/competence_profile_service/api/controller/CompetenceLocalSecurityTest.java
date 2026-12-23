package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ReadCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// A local run with sign-in off: reads and writes belong to the seeded user mikko,
// whatever the caller sends
@SpringJUnitWebConfig(CompetenceMvcTestConfiguration.class)
@ActiveProfiles("local")
@TestPropertySource(properties = "app.auth.disabled=true")
class CompetenceLocalSecurityTest {

    private static final String COMPETENCES = "/v1/competences";
    private static final String COMPETENCE_BODY = """
            [{"skillId":"a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5","rating":3}]
            """;
    private static final UUID ID = UUID.fromString("6fd12577-a52a-47e2-8459-15c1f1216532");
    private static final AuthenticatedUser MIKKO = new AuthenticatedUser(
            "a1b2c3d4-0002-4000-a000-000000000002", "Mikko", "Virtanen", "mikko.virtanen@example.com");

    @MockitoBean
    private ManageOwnProfilePort ownProfile;

    @MockitoBean
    private ReadCompetencesPort competences;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void getProfile_localProfile_readsTheSeededUsersProfile(boolean sendsBearer) throws Exception {
        mockMvc.perform(withBearer(get(COMPETENCES), sendsBearer)).andExpect(status().isOk());

        verify(ownProfile).getProfile(MIKKO);
        verifyNoInteractions(jwtDecoder);
    }

    @ParameterizedTest
    @CsvSource({"false,", "true,", "false,http://localhost"})
    void createCompetences_localProfile_savesForTheSeededUser(boolean sendsBearer, String origin) throws Exception {
        MockHttpServletRequestBuilder request = withBearer(post(COMPETENCES), sendsBearer)
                .contentType(MediaType.APPLICATION_JSON)
                .content(COMPETENCE_BODY);
        if (origin != null) {
            request.header(HttpHeaders.ORIGIN, origin);
        }

        mockMvc.perform(request)
                .andExpect(status().isCreated());

        verify(ownProfile).saveCompetences(eq(MIKKO), anyList());
        verifyNoInteractions(jwtDecoder);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://other.example", "null"})
    void createCompetences_otherOrigin_requiresCsrfProtection(String origin) throws Exception {
        mockMvc.perform(post(COMPETENCES)
                        .header(HttpHeaders.ORIGIN, origin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(COMPETENCE_BODY))
                .andExpect(status().isForbidden());

        verifyNoInteractions(ownProfile, competences, jwtDecoder);
    }

    @ParameterizedTest
    @ValueSource(strings = {"text/plain", "application/x-www-form-urlencoded"})
    void createCompetences_formContentType_requiresCsrfProtection(String contentType) throws Exception {
        mockMvc.perform(post(COMPETENCES).contentType(contentType))
                .andExpect(status().isForbidden());

        verifyNoInteractions(ownProfile, competences, jwtDecoder);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void updateCompetenceRating_localProfile_updatesTheSeededUsersCompetence(boolean sendsBearer) throws Exception {
        when(ownProfile.updateCompetenceRating(MIKKO, ID, 4))
                .thenReturn(new Competence(ID, UUID.randomUUID(), UUID.randomUUID(), 4));

        mockMvc.perform(withBearer(patch(COMPETENCES + "/" + ID), sendsBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":4}"))
                .andExpect(status().isOk());

        verify(ownProfile).updateCompetenceRating(MIKKO, ID, 4);
        verifyNoInteractions(jwtDecoder);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void deleteCompetence_localProfile_deletesTheSeededUsersCompetence(boolean sendsBearer) throws Exception {
        mockMvc.perform(withBearer(delete(COMPETENCES + "/" + ID), sendsBearer))
                .andExpect(status().isNoContent());

        verify(ownProfile).deleteCompetence(MIKKO, ID);
        verifyNoInteractions(jwtDecoder);
    }

    private static MockHttpServletRequestBuilder withBearer(MockHttpServletRequestBuilder request, boolean sendsBearer) {
        return sendsBearer ? request.header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token") : request;
    }
}
