package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The batch lookup against the seeded database. The "test" profile keeps the cache in memory.
@SpringBootTest(properties = "management.tracing.export.otlp.enabled=false")
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
@ActiveProfiles("test")
class SkillsByIdsIT {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void getSkillsByIds_unknownIdAmongKnownOnes_leavesItOut(@Autowired WebApplicationContext context) throws Exception {
        List<String> known = jdbc.queryForList("SELECT id::text FROM skills ORDER BY name LIMIT 2", String.class);
        MockMvc mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();

        mockMvc.perform(get("/v1/skills/by-ids")
                        .param("ids", known.get(0), UUID.randomUUID().toString(), known.get(1))
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_USER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.skills[*].id", containsInAnyOrder(known.get(0), known.get(1))));
    }

    @Test
    void unknownSortIsInvalidInput(@Autowired WebApplicationContext context) throws Exception {
        MockMvc mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();

        mockMvc.perform(get("/v1/skills").param("sort", "nonexistent")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_USER"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }
}
