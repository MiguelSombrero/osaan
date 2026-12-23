package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.IntFunction;
import java.util.stream.IntStream;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Added skills against PostgreSQL: the database holds the unique name and the limit
@SpringBootTest(properties = "management.tracing.export.otlp.enabled=false")
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
@ActiveProfiles("test")
class AddedSkillsIT {

    private static final String SKILLS = "/v1/skills";
    private static final String ADMIN_SKILLS = "/v1/admin/skills";

    @Autowired
    private JdbcTemplate jdbc;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void addSkill_isFoundBySearchIdAndNameAsNotApproved() throws Exception {
        String person = person();
        String name = skillName();

        add(person, name).andExpect(status().isCreated());

        String id = jdbc.queryForObject("SELECT id::text FROM skills WHERE name = ?", String.class, name);
        mockMvc.perform(get(SKILLS).param("query", name).with(user(person)))
                .andExpect(jsonPath("$.skills[*].approved", contains(false)));
        mockMvc.perform(get(SKILLS + "/{id}", id).with(user(person)))
                .andExpect(jsonPath("$.approved").value(false))
                .andExpect(matchesExport("openapi/public.json", SKILLS + "/{skillId}"));
        mockMvc.perform(get(SKILLS + "/by-name").param("name", name).with(user(person)))
                .andExpect(jsonPath("$.approved").value(false))
                .andExpect(jsonPath("$.addedBy").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT added_by FROM skills WHERE name = ? AND added_at IS NOT NULL",
                String.class, name)).isEqualTo(person);
    }

    @Test
    void addSkill_nameTheCatalogHasInAnotherCase_returns409() throws Exception {
        add(person(), "JaVa")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").doesNotExist());
    }

    @Test
    void addSkill_twoPeopleAddingOneNameAtOnce_oneSucceedsAndTheOtherGets409() throws Exception {
        String name = skillName();

        List<Integer> statuses = atOnce(2, i -> statusOfAdd(person(), name));

        assertThat(statuses).containsExactlyInAnyOrder(201, 409);
    }

    @Test
    void addSkill_twentyFirstWaitingSkill_isRefusedWhileOthersCanStillAdd() throws Exception {
        String person = person();
        for (int i = 0; i < 20; i++) {
            add(person, skillName()).andExpect(status().isCreated());
        }

        add(person, skillName())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:skill-waiting-limit"))
                .andExpect(matchesExport("openapi/public.json", SKILLS));
        add(person(), skillName()).andExpect(status().isCreated());
    }

    @Test
    void addSkill_onePersonAddingAtOnceAtNineteenWaiting_getsOnlyOneMore() throws Exception {
        String person = person();
        for (int i = 0; i < 19; i++) {
            add(person, skillName()).andExpect(status().isCreated());
        }

        List<Integer> statuses = atOnce(5, i -> statusOfAdd(person, skillName()));

        assertThat(statuses).containsExactlyInAnyOrder(201, 409, 409, 409, 409);
    }

    @ParameterizedTest
    @ValueSource(strings = {SKILLS, ADMIN_SKILLS})
    void addSkill_adminAddingAWaitingName_getsItsOwnProblemType(String path) throws Exception {
        String name = skillName();
        add(person(), name).andExpect(status().isCreated());

        mockMvc.perform(post(path).with(admin()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name.toUpperCase() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("urn:osaan:problem:skill-awaits-review"))
                .andExpect(matchesExport(path.equals(SKILLS) ? "openapi/public.json" : "openapi/admin.json", path));
    }

    private ResultActions add(String person, String name) throws Exception {
        return mockMvc.perform(post(SKILLS).with(user(person))
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + name + "\"}"));
    }

    private int statusOfAdd(String person, String name) {
        try {
            return add(person, name).andReturn().getResponse().getStatus();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static List<Integer> atOnce(int requests, IntFunction<Integer> request) throws Exception {
        CyclicBarrier start = new CyclicBarrier(requests);
        try (ExecutorService executor = Executors.newFixedThreadPool(requests)) {
            List<CompletableFuture<Integer>> answers = IntStream.range(0, requests)
                    .mapToObj(i -> CompletableFuture.supplyAsync(() -> {
                        try {
                            start.await(10, TimeUnit.SECONDS);
                        } catch (Exception e) {
                            throw new IllegalStateException(e);
                        }
                        return request.apply(i);
                    }, executor))
                    .toList();
            return answers.stream().map(CompletableFuture::join).toList();
        }
    }

    private static String person() {
        return UUID.randomUUID().toString();
    }

    private static String skillName() {
        return "added " + UUID.randomUUID();
    }

    private static RequestPostProcessor user(String subject) {
        return jwt().jwt(token -> token.subject(subject)).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }

    private static RequestPostProcessor admin() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"));
    }
}
