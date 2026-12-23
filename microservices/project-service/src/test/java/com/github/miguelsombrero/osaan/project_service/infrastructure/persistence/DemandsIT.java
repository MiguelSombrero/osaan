package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.application.DemandService;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.DemandChangedException;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import com.github.miguelsombrero.osaan.project_service.application.DemandSaving;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
    private DemandSaving saving;

    @Autowired
    private DemandRepository demands;

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DemandService narrowing;

    @Autowired
    private StaffingRepository staffing;

    @MockitoBean
    private SkillCatalog skills;

    @MockitoBean
    private JwtDecoder decoder;

    @MockitoBean
    private CompetenceDirectory competences;

    private MockMvc mvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void save_twoRequestsAtOnce_bothSucceedAndTheProjectHasOneDemand() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            Project project = project();

            List<Boolean> outcomes = race(
                    () -> save(project, terms(JAVA)) != null,
                    () -> save(project, terms(PYTHON)) != null);

            assertThat(outcomes).containsExactly(true, true);
            assertThat(rows("demands", "project_id", project.id())).isOne();
        }
    }

    @Test
    void save_aProjectWithADemand_replacesIt() {
        Project project = project();
        Demand first = save(project, terms(JAVA));

        Demand second = save(project, terms(JAVA, PYTHON));

        assertThat(demands.find(project.id())).contains(second);
        assertThat(rows("demand_competences", "demand_id", first.id())).isZero();
    }

    @Test
    void remove_byTheIdOfAReplacedDemand_leavesTheNewOne() {
        Project project = project();
        Demand first = save(project, terms(JAVA));
        Demand second = save(project, terms(PYTHON));

        demands.remove(project.id(), first.id());

        assertThat(demands.find(project.id())).contains(second);
    }

    // The write is a delete and then inserts: without one transaction a failing insert would lose the demand
    @Test
    void narrow_theWriteFails_keepsTheOldDemand() {
        Project project = project();
        Demand demand = save(project, terms(JAVA, PYTHON));
        UUID person = member(project);
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java", PYTHON, "Python"));
        when(competences.holders(any())).thenReturn(Map.of(person, Map.of(JAVA, 5)));
        jdbc.sql("""
                CREATE FUNCTION refuse_competences() RETURNS trigger LANGUAGE plpgsql AS
                $$ BEGIN RAISE EXCEPTION 'refused'; END $$""").update();
        jdbc.sql("CREATE TRIGGER refuse BEFORE INSERT ON demand_competences EXECUTE FUNCTION refuse_competences()")
                .update();
        try {
            assertThatThrownBy(() -> narrowing.narrow(project.id(), project.ownerSubject(), person))
                    .isInstanceOf(DataAccessException.class);
        } finally {
            jdbc.sql("DROP FUNCTION refuse_competences CASCADE").update();
        }

        assertThat(demands.find(project.id())).contains(demand);
    }

    @Test
    void narrow_theDemandSavedWhileTheRatingsAreRead_keepsTheNewerOne() {
        Project project = project();
        save(project, terms(JAVA, PYTHON));
        UUID person = member(project);
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java", PYTHON, "Python"));
        List<Demand> newer = new ArrayList<>();
        when(competences.holders(any())).thenAnswer(invocation -> {
            newer.add(save(project, terms(PYTHON)));
            return Map.of(person, Map.of(JAVA, 5));
        });

        assertThatThrownBy(() -> narrowing.narrow(project.id(), project.ownerSubject(), person))
                .isInstanceOf(DemandChangedException.class);

        assertThat(demands.find(project.id())).contains(newer.getFirst());
    }

    private UUID member(Project project) {
        UUID person = UUID.randomUUID();
        staffing.add(project.id(), new Member(person, new Allocation(0)));
        return person;
    }

    @Test
    void delete_project_removesItsDemand() {
        Project project = project();
        Demand demand = save(project, terms(JAVA, PYTHON));
        assertThat(demands.find(project.id())).contains(demand);

        projects.delete(project.id(), project.ownerSubject());

        assertThat(rows("demands", "id", demand.id())).isZero();
        assertThat(rows("demand_competences", "demand_id", demand.id())).isZero();
    }

    @Test
    void get_aSkillTheCatalogNoLongerHas_removesTheDemand() throws Exception {
        Project project = project();
        save(project, terms(JAVA, PYTHON));
        when(skills.names(any())).thenReturn(Map.of(JAVA, "Java"));

        mvc.perform(read(project)).andExpect(status().isNoContent());

        assertThat(demands.find(project.id())).isEmpty();
    }

    @Test
    void get_catalogDown_answersUnavailableAndRemovesNothing() throws Exception {
        Project project = project();
        Demand demand = save(project, terms(JAVA));
        when(skills.names(any())).thenThrow(new ServiceUnavailableException("skill-catalog-service is down"));

        mvc.perform(read(project)).andExpect(status().isServiceUnavailable());

        assertThat(demands.find(project.id())).contains(demand);
    }

    private Project project() {
        return projects.create(UUID.randomUUID().toString(), new ProjectDetails("Project " + UUID.randomUUID(), null));
    }

    private Demand save(Project project, DemandTerms terms) {
        return saving.save(project.id(), project.ownerSubject(), terms);
    }

    private static DemandTerms terms(UUID... skillIds) {
        return new DemandTerms(List.of(skillIds).stream().map(skill -> new RequiredCompetence(skill, 4)).toList(), 1);
    }

    private int rows(String table, String column, UUID id) {
        return jdbc.sql("SELECT count(*) FROM " + table + " WHERE " + column + " = :id")
                .param("id", id).query(Integer.class).single();
    }

    private MockHttpServletRequestBuilder read(Project project) {
        when(decoder.decode(project.ownerSubject())).thenReturn(Jwt.withTokenValue(project.ownerSubject())
                .header("alg", "RS256")
                .subject(project.ownerSubject())
                .claim("realm_access", Map.of("roles", List.of("MANAGER")))
                .build());
        return get("/v1/projects/{projectId}/demand", project.id())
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
