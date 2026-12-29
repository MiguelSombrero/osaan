package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(SkillMvcTestConfiguration.class)
class SkillControllerTest {

    private static final String EXPORT = "openapi/public.json";
    private static final String SKILLS = "/v1/skills";
    private static final String ONE = SKILLS + "/{skillId}";
    private static final String BY_NAME = SKILLS + "/by-name";
    private static final String BY_IDS = SKILLS + "/by-ids";
    private static final UUID SKILL_ID = UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");
    private static final Skill JAVA = new Skill(SKILL_ID, "java", SkillSource.ADMIN, true);

    @MockitoBean
    private ManageSkillsPort manageSkillsPort;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .defaultRequest(get("/").with(jwt().authorities(new SimpleGrantedAuthority("ROLE_USER"))))
                .build();
    }

    @Test
    void getSkills_returnsTheRequestedPageSortedByName() throws Exception {
        // Page 1 of 3, size 3: the page in the middle, neither first nor last
        when(manageSkillsPort.getSkills("java", PageRequest.of(1, 3, Sort.by("name"))))
                .thenReturn(new PageImpl<>(List.of(JAVA), PageRequest.of(1, 3), 9));

        mockMvc.perform(get(SKILLS).param("query", "java").param("page", "1").param("size", "3"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, SKILLS))
                .andExpect(jsonPath("$.skills[0].id").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$.skills[0].name").value("java"))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(3))
                .andExpect(jsonPath("$.totalElements").value(9))
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.first").value(false))
                .andExpect(jsonPath("$.last").value(false));
    }

    @Test
    void getSkills_unknownSort_returns400() throws Exception {
        mockMvc.perform(get(SKILLS).param("sort", "nonexistent"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, SKILLS));
    }

    @Test
    void getSkillsByIds_unknownSort_returns400() throws Exception {
        mockMvc.perform(get(BY_IDS).param("ids", SKILL_ID.toString()).param("sort", "nonexistent"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, BY_IDS));
    }

    @Test
    void getSkills_serviceFails_returns500() throws Exception {
        when(manageSkillsPort.getSkills(any(), any())).thenThrow(new IllegalStateException("boom"));

        mockMvc.perform(get(SKILLS))
                .andExpect(status().isInternalServerError())
                .andExpect(matchesExport(EXPORT, SKILLS));
    }

    @Test
    void getSkillsByIds_returnsTheSkillsTheCatalogHas() throws Exception {
        UUID unknownId = UUID.fromString("b3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");
        when(manageSkillsPort.getSkillsByIds(List.of(SKILL_ID, unknownId), PageRequest.of(0, 100, Sort.by("name"))))
                .thenReturn(new PageImpl<>(List.of(JAVA), PageRequest.of(0, 100), 1));

        mockMvc.perform(get(BY_IDS).param("ids", SKILL_ID.toString(), unknownId.toString()))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, BY_IDS))
                .andExpect(jsonPath("$.skills.length()").value(1))
                .andExpect(jsonPath("$.skills[0].id").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void getSkillsByIds_noIds_returns400() throws Exception {
        mockMvc.perform(get(BY_IDS))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, BY_IDS));
    }

    // A request line has a limit: the bound keeps a long list from failing as a 431 or a 414
    @Test
    void getSkillsByIds_moreIdsThanTheBound_returns400() throws Exception {
        String[] ids = Stream.generate(UUID::randomUUID).limit(101).map(UUID::toString).toArray(String[]::new);

        mockMvc.perform(get(BY_IDS).param("ids", ids))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, BY_IDS));
    }

    @Test
    void getSkillsByIds_invalidUuid_returns400() throws Exception {
        mockMvc.perform(get(BY_IDS).param("ids", "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, BY_IDS));
    }

    @Test
    void getSkill_returnsTheSkill() throws Exception {
        when(manageSkillsPort.getSkill(SKILL_ID)).thenReturn(JAVA);

        mockMvc.perform(get(ONE, SKILL_ID))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, ONE))
                .andExpect(jsonPath("$.id").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$.name").value("java"));
    }

    @Test
    void getSkill_unknownId_returns404() throws Exception {
        when(manageSkillsPort.getSkill(SKILL_ID)).thenThrow(new ResourceNotFoundException("Skill not found"));

        mockMvc.perform(get(ONE, SKILL_ID))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, ONE));
    }

    @Test
    void getSkillByName_returnsTheExactSkill() throws Exception {
        when(manageSkillsPort.getSkillByName("JaVa")).thenReturn(JAVA);

        mockMvc.perform(get(BY_NAME).param("name", "JaVa"))
                .andExpect(status().isOk())
                .andExpect(matchesExport(EXPORT, BY_NAME))
                .andExpect(jsonPath("$.id").value(SKILL_ID.toString()))
                .andExpect(jsonPath("$.name").value("java"));
    }

    @Test
    void getSkillByName_unknownName_returns404() throws Exception {
        when(manageSkillsPort.getSkillByName("jav")).thenThrow(new ResourceNotFoundException("Skill not found"));

        mockMvc.perform(get(BY_NAME).param("name", "jav"))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport(EXPORT, BY_NAME));
    }

    @Test
    void getSkillByName_blankName_returns400() throws Exception {
        mockMvc.perform(get(BY_NAME).param("name", "   "))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, BY_NAME));
    }

    @Test
    void getSkill_invalidUuid_returns400() throws Exception {
        mockMvc.perform(get(ONE, "not-a-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport(EXPORT, ONE));
    }
}
