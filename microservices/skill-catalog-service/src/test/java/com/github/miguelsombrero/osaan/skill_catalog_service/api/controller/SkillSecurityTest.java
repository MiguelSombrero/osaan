package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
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

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
    private static final String SKILL_ID = "c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8";
    private static final String ADMIN_SKILL = "/v1/admin/skills/" + SKILL_ID;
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
    void skills_userOrInheritedRole_areAllowed(String role) throws Exception {
        authenticateWithRole(role);
        when(manageSkillsPort.getSkills(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get(SKILLS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk());
    }

    @Test
    void adminEndpoints_adminRole_areAllowed() throws Exception {
        authenticateWithRole("ADMIN");

        mockMvc.perform(delete(ADMIN_SKILL).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isNoContent());

        verify(manageSkillsPort).deleteSkill(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"USER", "MANAGER"})
    void adminEndpoints_otherRole_return403(String role) throws Exception {
        authenticateWithRole(role);

        mockMvc.perform(delete(ADMIN_SKILL).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/admin.json", "/v1/admin/skills/{skillId}"));

        verifyNoInteractions(manageSkillsPort);
    }

    @ParameterizedTest
    @CsvSource({
            "USER, GET, /waiting", "MANAGER, GET, /waiting",
            "USER, POST, /{id}/approval", "MANAGER, POST, /{id}/approval",
            "USER, POST, /{id}/rejection", "MANAGER, POST, /{id}/rejection"})
    void decisionEndpoints_otherRole_return403(String role, String method, String path) throws Exception {
        authenticateWithRole(role);

        mockMvc.perform(request(HttpMethod.valueOf(method), "/v1/admin/skills" + path.replace("{id}", SKILL_ID))
                        .header(HttpHeaders.AUTHORIZATION, BEARER)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(manageSkillsPort);
    }

    @Test
    void skills_withoutUserRole_return403() throws Exception {
        authenticateWithRole("OTHER");

        mockMvc.perform(get(SKILLS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("insufficient_scope")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/forbidden"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(matchesExport("openapi/public.json", SKILLS));

        verifyNoInteractions(manageSkillsPort);
    }

    @ParameterizedTest
    @ValueSource(strings = {"GET " + SKILLS, "POST " + SKILLS, "POST /v1/admin/skills", "DELETE " + ADMIN_SKILL})
    void skills_withoutToken_return401(String endpoint) throws Exception {
        String[] parts = endpoint.split(" ");

        mockMvc.perform(request(HttpMethod.valueOf(parts[0]), parts[1]))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, startsWith("Bearer")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401));

        verifyNoInteractions(manageSkillsPort);
    }

    @Test
    void skills_invalidToken_return401() throws Exception {
        when(jwtDecoder.decode("skill-token")).thenThrow(new BadJwtException("not valid"));

        mockMvc.perform(get(SKILLS).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, containsString("invalid_token")))
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://problems.osaan.fi/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(matchesExport("openapi/public.json", SKILLS));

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
