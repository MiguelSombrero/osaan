package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import org.junit.jupiter.api.Test;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import org.springframework.http.MediaType;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// A local run with sign-in off: every request is let through, and a sent token is not read
@SpringJUnitWebConfig(SkillMvcTestConfiguration.class)
@ActiveProfiles("local")
@TestPropertySource(properties = "app.auth.disabled=true")
class SkillLocalSecurityTest {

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
    @ValueSource(booleans = {false, true})
    void requests_localProfile_needNoTokenAndIgnoreASentOne(boolean sendsBearer) throws Exception {
        when(manageSkillsPort.getSkills(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(withBearer(get("/v1/skills"), sendsBearer)).andExpect(status().isOk());
        mockMvc.perform(withBearer(delete("/v1/admin/skills/c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8"), sendsBearer))
                .andExpect(status().isNoContent());

        verifyNoInteractions(jwtDecoder);
    }

    @Test
    void addSkill_localProfile_addsAsTheSeededUser() throws Exception {
        when(manageSkillsPort.addSkill("elixir", "a1b2c3d4-0002-4000-a000-000000000002"))
                .thenReturn(Skill.addedByUser("elixir"));

        mockMvc.perform(post("/v1/skills").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"elixir\"}"))
                .andExpect(status().isCreated());
    }

    private static MockHttpServletRequestBuilder withBearer(MockHttpServletRequestBuilder request, boolean sendsBearer) {
        return sendsBearer ? request.header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token") : request;
    }
}
