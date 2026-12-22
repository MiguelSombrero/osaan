package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.application.DemandAdding;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandLimitReachedException;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.DuplicateDemandException;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan")
@Import(TestcontainersConfiguration.class)
class DemandsIT {

    // A race that the lock loses is lost only some of the time, so each test runs it many times
    private static final int ROUNDS = 25;
    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PYTHON = UUID.fromString("10000000-0000-0000-0000-000000000002");

    @Autowired
    private DemandAdding adding;

    @Autowired
    private DemandRepository demands;

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private JdbcClient jdbc;

    @MockitoBean
    private SkillCatalog skills;

    @MockitoBean
    private JwtDecoder decoder;

    private MockMvc mvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void add_twoRequestsForTheTenthPlace_exactlyOneSucceeds() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            Project project = project();
            IntStream.range(0, 9).forEach(i -> add(project, terms(UUID.randomUUID())));

            List<Boolean> outcomes = race(
                    () -> tryAdd(project, terms(UUID.randomUUID())),
                    () -> tryAdd(project, terms(UUID.randomUUID())));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(demands.findByProject(project.id())).hasSize(10);
        }
    }

    @Test
    void add_theSameDemandTwiceAtOnce_exactlyOneSucceeds() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            Project project = project();

            List<Boolean> outcomes = race(
                    () -> tryAdd(project, terms(JAVA, PYTHON)),
                    () -> tryAdd(project, terms(PYTHON, JAVA)));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(demands.findByProject(project.id())).hasSize(1);
        }
    }

    @Test
    void remove_demandOfAnotherProject_leavesIt() {
        Project other = project();
        Demand demand = add(other, terms(JAVA));

        assertThat(demands.remove(project().id(), demand.id())).isFalse();

        assertThat(demands.findByProject(other.id())).containsExactly(demand);
    }

    @Test
    void delete_project_removesItsDemands() {
        Project project = project();
        Demand demand = add(project, terms(JAVA, PYTHON));
        assertThat(demands.findByProject(project.id())).containsExactly(demand);

        projects.delete(project.id(), project.ownerSubject());

        assertThat(rows("demands", "id", demand.id())).isZero();
        assertThat(rows("demand_competences", "demand_id", demand.id())).isZero();
    }

    @Test
    void list_aSkillTheCatalogNoLongerHas_removesItsDemandAndKeepsTheOthers() throws Exception {
        Project project = project();
        Demand kept = add(project, terms(JAVA));
        add(project, terms(JAVA, PYTHON));
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java"));

        mvc.perform(list(project))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(kept.id().toString()));

        assertThat(demands.findByProject(project.id())).containsExactly(kept);
    }

    @Test
    void list_catalogDown_answersUnavailableAndRemovesNothing() throws Exception {
        Project project = project();
        Demand first = add(project, terms(JAVA));
        Demand second = add(project, terms(PYTHON));
        when(skills.names(any())).thenThrow(new ServiceUnavailableException("skill-catalog-service is down"));

        mvc.perform(list(project)).andExpect(status().isServiceUnavailable());

        assertThat(demands.findByProject(project.id())).containsExactly(first, second);
    }

    private Project project() {
        return projects.create(UUID.randomUUID().toString(), new ProjectDetails("Project " + UUID.randomUUID(), null));
    }

    private Demand add(Project project, DemandTerms terms) {
        return adding.add(project.id(), project.ownerSubject(), terms);
    }

    private static DemandTerms terms(UUID... skillIds) {
        return new DemandTerms(List.of(skillIds).stream().map(skill -> new RequiredCompetence(skill, 4)).toList(), 1);
    }

    private boolean tryAdd(Project project, DemandTerms terms) {
        try {
            add(project, terms);
            return true;
        } catch (DemandLimitReachedException | DuplicateDemandException refused) {
            return false;
        }
    }

    private int rows(String table, String column, UUID id) {
        return jdbc.sql("SELECT count(*) FROM " + table + " WHERE " + column + " = :id")
                .param("id", id).query(Integer.class).single();
    }

    private MockHttpServletRequestBuilder list(Project project) {
        when(decoder.decode(project.ownerSubject())).thenReturn(Jwt.withTokenValue(project.ownerSubject())
                .header("alg", "RS256")
                .subject(project.ownerSubject())
                .claim("realm_access", Map.of("roles", List.of("MANAGER")))
                .build());
        return get("/v1/projects/{projectId}/demands", project.id())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + project.ownerSubject());
    }

    /** Starts every task together and answers with whether each one succeeded. */
    private static List<Boolean> race(Callable<Boolean> first, Callable<Boolean> second) throws Exception {
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            List<Future<Boolean>> futures = new ArrayList<>();
            for (Callable<Boolean> task : List.of(first, second)) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(10, TimeUnit.SECONDS)) {
                        throw new IllegalStateException("The race did not start");
                    }
                    return task.call();
                }));
            }
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<Boolean> outcomes = new ArrayList<>();
            for (Future<Boolean> future : futures) {
                outcomes.add(future.get(20, TimeUnit.SECONDS));
            }
            return outcomes;
        }
    }
}
