package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(SkillMvcTestConfiguration.class)
class SkillSecurityTest {

    private static final String SKILLS = "/v1/skills";
    private static final String ADMIN_SKILL = "/v1/admin/skills/c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8";
    private static final String BEARER = "Bearer skill-token";

    @MockitoBean
    private ManageSkillsPort manageSkillsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"USER", "MANAGER", "ADMIN"})
    void skillsAllowUserAndInheritedRoles(String role) throws Exception {
        authenticateWithRole(role);
        when(manageSkillsPort.getSkills(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get(SKILLS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
    }

    @Test
    void adminEndpointsAllowAdmin() throws Exception {
        authenticateWithRole("ADMIN");

        mockMvc.perform(delete(ADMIN_SKILL).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isNoContent());

        verify(manageSkillsPort).deleteSkill(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"USER", "MANAGER"})
    void adminEndpointsRejectOtherRoles(String role) throws Exception {
        authenticateWithRole(role);

        mockMvc.perform(delete(ADMIN_SKILL).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden());

        verifyNoInteractions(manageSkillsPort);
    }

    @Test
    void skillsRejectAuthenticatedCallerWithoutUserRole() throws Exception {
        authenticateWithRole("OTHER");

        mockMvc.perform(get(SKILLS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden());

        verifyNoInteractions(manageSkillsPort);
    }

    @ParameterizedTest
    @ValueSource(strings = {"GET " + SKILLS, "POST /v1/admin/skills", "DELETE " + ADMIN_SKILL})
    void skillsRequireAuthentication(String endpoint) throws Exception {
        String[] parts = endpoint.split(" ");

        mockMvc.perform(request(HttpMethod.valueOf(parts[0]), parts[1]))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(manageSkillsPort);
    }

    @Test
    void skillsRejectAnInvalidToken() throws Exception {
        when(jwtDecoder.decode("skill-token")).thenThrow(new BadJwtException("not valid"));

        mockMvc.perform(get(SKILLS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(manageSkillsPort);
    }

    private void authenticateWithRole(String role) {
        Jwt jwt = Jwt.withTokenValue("skill-token")
                .header("alg", "RS256")
                .subject("skill-subject")
                .claim("realm_access", Map.of("roles", List.of(role)))
                .build();
        when(jwtDecoder.decode(jwt.getTokenValue())).thenReturn(jwt);
    }
}
