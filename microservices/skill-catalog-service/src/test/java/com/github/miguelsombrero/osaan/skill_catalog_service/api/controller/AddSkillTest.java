package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.service.ManageSkillsService;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.repository.SkillRepository;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.valueobject.SkillSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.UUID;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The controller with the real service: what a skill is depends on who adds it
@SpringJUnitWebConfig(SkillMvcTestConfiguration.class)
@Import(ManageSkillsService.class)
class AddSkillTest {

    private static final String SKILLS = "/v1/skills";
    private static final String CLAIMING = """
            {"name": "Elixir", "source": "ADMIN", "approved": true}""";
    private static final UUID SKILL_ID = UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");

    @MockitoBean
    private SkillRepository repository;

    @MockitoBean
    private SkillEventPublisher events;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void addSkill_userClaimingAnApprovedAdminSkill_addsAWaitingUserSkill() throws Exception {
        when(repository.saveAdded(any(), anyString(), anyInt()))
                .thenAnswer(invocation -> withId(invocation.getArgument(0)));

        mockMvc.perform(post(SKILLS).with(signedIn("ROLE_USER"))
                        .contentType(MediaType.APPLICATION_JSON).content(CLAIMING))
                .andExpect(status().isCreated())
                .andExpect(matchesExport("openapi/public.json", SKILLS))
                .andExpect(header().string("Location", SKILLS + "/" + SKILL_ID))
                .andExpect(jsonPath("$.name").value("elixir"))
                .andExpect(jsonPath("$.source").value("USER"))
                .andExpect(jsonPath("$.approved").value(false))
                .andExpect(jsonPath("$.addedBy").doesNotExist());

        verify(repository).saveAdded(Skill.addedByUser("elixir"), "adder", Skill.MAX_WAITING_PER_PERSON);
    }

    @Test
    void addSkill_admin_addsAnApprovedAdminSkill() throws Exception {
        ArgumentCaptor<Skill> saved = ArgumentCaptor.forClass(Skill.class);
        when(repository.save(saved.capture())).thenAnswer(invocation -> withId(invocation.getArgument(0)));

        mockMvc.perform(post(SKILLS).with(signedIn("ROLE_ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Elixir\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("ADMIN"))
                .andExpect(jsonPath("$.approved").value(true));

        assertThat(saved.getValue().source()).isEqualTo(SkillSource.ADMIN);
    }

    @Test
    void addSkill_nameOver50Characters_returns400() throws Exception {
        mockMvc.perform(post(SKILLS).with(signedIn("ROLE_USER"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + "a".repeat(51) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport("openapi/public.json", SKILLS));
    }

    private static RequestPostProcessor signedIn(String role) {
        return jwt().jwt(token -> token.subject("adder")).authorities(new SimpleGrantedAuthority(role));
    }

    private static Skill withId(Skill skill) {
        return new Skill(SKILL_ID, skill.name(), skill.source(), skill.approved());
    }
}
