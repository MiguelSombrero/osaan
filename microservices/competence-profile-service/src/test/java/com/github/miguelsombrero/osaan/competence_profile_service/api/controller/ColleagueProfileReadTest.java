package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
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
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The real read service behind the controller: it decides the 404 and what of the employee is answered
@SpringJUnitWebConfig(ColleagueProfileReadTest.WithReadService.class)
class ColleagueProfileReadTest {

    @Configuration(proxyBeanMethods = false)
    @Import(CompetenceMvcTestConfiguration.class)
    @ComponentScan(basePackages = "com.github.miguelsombrero.osaan.competence_profile_service.application.service", useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.REGEX, pattern = ".*\\.CompetenceReadService"))
    static class WithReadService {
    }

    private static final String PROFILE = "/v1/competences/employees/{employeeId}";
    private static final String BEARER = "Bearer colleague-token";
    private static final UUID EMPLOYEE_ID = UUID.fromString("aaaaaaaa-0000-0000-0000-000000000001");
    private static final UUID SKILL_ID = UUID.fromString("bbbbbbbb-0000-0000-0000-000000000001");
    private static final UUID COMPETENCE_ID = UUID.fromString("cccccccc-0000-0000-0000-000000000001");

    @MockitoBean
    private ManageOwnProfilePort ownProfile;

    @MockitoBean
    private CompetenceRepository repository;

    @MockitoBean
    private CompetenceDirectoryPort directory;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        Jwt jwt = Jwt.withTokenValue("colleague-token")
                .header("alg", "RS256")
                .subject("someone-else")
                .claim("realm_access", Map.of("roles", List.of("USER")))
                .build();
        when(jwtDecoder.decode(jwt.getTokenValue())).thenReturn(jwt);
    }

    @Test
    void colleagueProfile_plainUser_readsNameEmailAndCompetencesOnly() throws Exception {
        when(directory.getEmployees(List.of(EMPLOYEE_ID))).thenReturn(List.of(
                new Employee(EMPLOYEE_ID, "Liisa", "Virtanen", "liisa@example.com", "liisa-subject")));
        when(repository.findByEmployeeId(EMPLOYEE_ID))
                .thenReturn(List.of(new Competence(COMPETENCE_ID, EMPLOYEE_ID, SKILL_ID, 4)));
        when(directory.findSkillsByIds(java.util.Set.of(SKILL_ID))).thenReturn(List.of(new Skill(SKILL_ID, "java")));

        // Strict: a field the profile is not allowed to carry fails the comparison
        mockMvc.perform(get(PROFILE, EMPLOYEE_ID).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"firstName":"Liisa","lastName":"Virtanen","email":"liisa@example.com",
                         "competences":[{"id":"%s","skillName":"java","rating":4}]}""".formatted(COMPETENCE_ID),
                        org.springframework.test.json.JsonCompareMode.STRICT))
                .andExpect(matchesExport("openapi/competence-profile.json", PROFILE));
    }

    @Test
    void colleagueProfile_unknownId_returns404() throws Exception {
        mockMvc.perform(get(PROFILE, EMPLOYEE_ID).header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isNotFound())
                .andExpect(matchesExport("openapi/competence-profile.json", PROFILE));

        verifyNoInteractions(repository);
    }

    @Test
    void colleagueProfile_malformedId_returns400() throws Exception {
        mockMvc.perform(get(PROFILE, "not-an-id").header(HttpHeaders.AUTHORIZATION, BEARER))
                .andExpect(status().isBadRequest())
                .andExpect(matchesExport("openapi/competence-profile.json", PROFILE));

        verifyNoInteractions(repository, directory);
    }
}
