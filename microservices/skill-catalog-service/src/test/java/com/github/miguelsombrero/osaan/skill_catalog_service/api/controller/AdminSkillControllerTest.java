package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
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

@SpringJUnitWebConfig(SkillMvcTestConfiguration.class)
class AdminSkillControllerTest {

    private static final String EXPORT = "openapi/admin.json";
    private static final String SKILLS = "/v1/admin/skills";
    private static final String ONE = SKILLS + "/{skillId}";
    private static final UUID SKILL_ID = UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");

    @MockitoBean
    private ManageSkillsPort manageSkillsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        Jwt token = Jwt.withTokenValue("controller-token")
                .header("alg", "RS256")
                .subject("skill-admin")
                .claim("realm_access", Map.of("roles", List.of("ADMIN")))
                .build();
        when(jwtDecoder.decode(token.getTokenValue())).thenReturn(token);

        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + token.getTokenValue()))
                .build();
    }

    @Test
    void createSkill_returns201WithTheLocationOfTheCreatedSkill() throws Exception {
        when(manageSkillsPort.createSkill("java")).thenReturn(new Skill(SKILL_ID, "java", SkillSource.ADMIN, true));

        mockMvc.perform(post(SKILLS).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"java\"}"))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(EXPORT, SKILLS))
                .andExpect(header().string(HttpHeaders.LOCATION, SKILLS + "/" + SKILL_ID))
                .andExpect(jsonPath("$.id").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$.name").value("java"));
    }

    @Test
    void createSkill_malformedBody_returns400() throws Exception {
        mockMvc.perform(post(SKILLS).contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, SKILLS));

        verifyNoInteractions(manageSkillsPort);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"name\":\"\"}", "{\"name\":\"   \"}", "{}",
            "{\"name\":\"012345678901234567890123456789012345678901234567890\"}"})
    void createSkill_blankMissingOrTooLongName_returns400BeforeCallingService(String body) throws Exception {
        mockMvc.perform(post(SKILLS).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, SKILLS));

        verifyNoInteractions(manageSkillsPort);
    }

    @Test
    void createSkill_nameInUse_returns409() throws Exception {
        when(manageSkillsPort.createSkill("java")).thenThrow(new DuplicateKeyException("skills_name_key"));

        mockMvc.perform(post(SKILLS).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"java\"}"))
                .andExpect(status().isConflict())
                .andExpect(matchesExport(EXPORT, SKILLS));
    }

    @Test
    void deleteSkill_returns204() throws Exception {
        mockMvc.perform(delete(ONE, SKILL_ID))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(EXPORT, ONE));

        verify(manageSkillsPort).deleteSkill(SKILL_ID);
    }

    @Test
    void deleteSkill_invalidUuid_returns400() throws Exception {
        mockMvc.perform(delete(ONE, "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, ONE));
    }
}
