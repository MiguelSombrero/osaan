package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The responses of both controllers, with real error handling, against the committed exports
@SpringJUnitWebConfig(SkillMvcTestConfiguration.class)
class SkillContractTest {

    private static final String PUBLIC = "openapi/public.json";
    private static final String ADMIN = "openapi/admin.json";
    private static final String SKILLS = "/v1/skills";
    private static final String ONE = SKILLS + "/{skillId}";
    private static final String ADMIN_SKILLS = "/v1/admin/skills";
    private static final String ADMIN_ONE = ADMIN_SKILLS + "/{skillId}";
    private static final UUID SKILL_ID = UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");
    private static final Skill JAVA = new Skill(SKILL_ID, "java");

    @MockitoBean
    private ManageSkillsPort manageSkillsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"),
                        new SimpleGrantedAuthority("ROLE_USER"))))
                .build();
    }

    @Test
    void successfulResponsesMatchTheExports() throws Exception {
        when(manageSkillsPort.getSkills(any(), any()))
                .thenReturn(new PageImpl<>(List.of(JAVA), PageRequest.of(0, 20), 1));
        when(manageSkillsPort.getSkill(SKILL_ID)).thenReturn(JAVA);
        when(manageSkillsPort.createSkill("java")).thenReturn(JAVA);

        mockMvc.perform(get(SKILLS))
                .andExpect(status().isOk())
                .andExpect(matchesExport(PUBLIC, SKILLS));
        mockMvc.perform(get(ONE, SKILL_ID))
                .andExpect(status().isOk())
                .andExpect(matchesExport(PUBLIC, ONE));
        mockMvc.perform(post(ADMIN_SKILLS).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"java\"}"))
                .andExpect(status().isCreated())
                .andExpect(matchesExport(ADMIN, ADMIN_SKILLS));
        mockMvc.perform(delete(ADMIN_ONE, SKILL_ID))
                .andExpect(status().isNoContent())
                .andExpect(matchesExport(ADMIN, ADMIN_ONE));
    }

    @Test
    void errorResponsesMatchTheExports() throws Exception {
        when(manageSkillsPort.getSkill(SKILL_ID)).thenThrow(new ResourceNotFoundException("Skill not found"));
        when(manageSkillsPort.getSkills(any(), any())).thenThrow(new IllegalStateException("boom"));

        mockMvc.perform(get(ONE, SKILL_ID))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(PUBLIC, ONE));
        mockMvc.perform(get(ONE, "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(PUBLIC, ONE));
        mockMvc.perform(get(SKILLS))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(PUBLIC, SKILLS));
        mockMvc.perform(post(ADMIN_SKILLS).contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(ADMIN, ADMIN_SKILLS));
        mockMvc.perform(delete(ADMIN_ONE, "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(ADMIN, ADMIN_ONE));
    }
}
