package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.RabbitMqTestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.SkillEventPublisher;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static com.github.miguelsombrero.osaan.core.openapi.ExportedContract.matchesExport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Decisions against PostgreSQL: the first of two holds because its row lock and the other's condition make it so
@SpringBootTest(properties = "management.tracing.export.otlp.enabled=false")
@Import({TestcontainersConfiguration.class, RabbitMqTestcontainersConfiguration.class})
@ActiveProfiles("test")
class DecideSkillsIT {

    private static final String ADMIN_SKILLS = "/v1/admin/skills";
    private static final String APPROVAL = ADMIN_SKILLS + "/{skillId}/approval";
    private static final String REJECTION = ADMIN_SKILLS + "/{skillId}/rejection";
    private static final String ALREADY_APPROVED = "urn:osaan:problem:skill-already-approved";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ManageSkillsPort skills;

    @Autowired
    private PlatformTransactionManager transactions;

    @MockitoSpyBean
    private SkillEventPublisher events;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp(@Autowired WebApplicationContext context) {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void rejectSkill_meetingAnApproval_gets409AndDeletesNothing() throws Exception {
        UUID id = waitingSkill(skillName());

        int late = whileUncommitted(() -> skills.approveSkill(id, null, "first"), post(REJECTION, id));

        assertThat(late).isEqualTo(409);
        assertThat(jdbc.queryForObject("SELECT approved FROM skills WHERE id = ?", Boolean.class, id)).isTrue();
        verify(events, never()).publishSkillDeletedEvent(any());
    }

    @Test
    void approveSkill_meetingARejection_gets404() throws Exception {
        UUID id = waitingSkill(skillName());

        int late = whileUncommitted(() -> skills.rejectSkill(id, "first"),
                post(APPROVAL, id).contentType(MediaType.APPLICATION_JSON).content("{}"));

        assertThat(late).isEqualTo(404);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM skills WHERE id = ?", Integer.class, id)).isZero();
    }

    @Test
    void rejectSkill_approvedSkill_gets409WithItsProblemType() throws Exception {
        UUID id = waitingSkill(skillName());
        skills.approveSkill(id, null, "first");

        mockMvc.perform(post(REJECTION, id).with(admin()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value(ALREADY_APPROVED))
                .andExpect(matchesExport("openapi/admin.json", REJECTION));
    }

    @Test
    void approveSkill_approvedSkill_gets409AndKeepsItsName() throws Exception {
        String name = skillName();
        UUID id = waitingSkill(name);
        skills.approveSkill(id, null, "first");

        mockMvc.perform(post(APPROVAL, id).with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + skillName() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value(ALREADY_APPROVED));

        assertThat(jdbc.queryForObject("SELECT name FROM skills WHERE id = ?", String.class, id)).isEqualTo(name);
    }

    @Test
    void approveSkill_editedToATakenName_gets409AndChangesNothing() throws Exception {
        String name = skillName();
        UUID id = waitingSkill(name);

        mockMvc.perform(post(APPROVAL, id).with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\" JAVA \"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").doesNotExist())
                .andExpect(matchesExport("openapi/admin.json", APPROVAL));

        assertThat(jdbc.queryForObject("SELECT name FROM skills WHERE id = ? AND NOT approved", String.class, id))
                .isEqualTo(name);
    }

    @Test
    void approveSkill_editedName_isSavedNormalizedWithTheApproval() throws Exception {
        String name = skillName();
        UUID id = waitingSkill(name);

        mockMvc.perform(post(APPROVAL, id).with(admin())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\" E " + name.substring(6) + " \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("e " + name.substring(6)));

        assertThat(jdbc.queryForObject("SELECT name FROM skills WHERE id = ? AND approved", String.class, id))
                .isEqualTo("e " + name.substring(6));
    }

    @Test
    void getWaitingSkills_listsOnlyWaitingOnesOldestFirst() throws Exception {
        String older = skillName();
        String newer = skillName();
        String approved = skillName();
        waitingSkill(older);
        skills.approveSkill(waitingSkill(approved), null, "first");
        waitingSkill(newer);

        assertThat(allWaitingNames()).containsSubsequence(older, newer).doesNotContain(approved, "java");
    }

    @Test
    void getWaitingSkills_tellsWhenEachWasAddedButNotByWhom() throws Exception {
        UUID id = waitingSkill(skillName());
        Instant added = jdbc.queryForObject("SELECT added_at FROM skills WHERE id = ?", OffsetDateTime.class, id)
                .toInstant();

        List<Map<String, Object>> row = waitingRows(id);

        assertThat(row).singleElement().satisfies(skill -> {
            assertThat(Instant.parse((String) skill.get("addedAt"))).isEqualTo(added);
            assertThat(skill).containsOnlyKeys("id", "name", "source", "approved", "addedAt");
        });
    }

    private List<Map<String, Object>> waitingRows(UUID id) throws Exception {
        for (int page = 0; ; page++) {
            String body = mockMvc.perform(get(ADMIN_SKILLS + "/waiting").param("page", "" + page).with(admin()))
                    .andReturn().getResponse().getContentAsString();
            List<Map<String, Object>> rows = JsonPath.read(body, "$.skills[?(@.id == '" + id + "')]");
            if (!rows.isEmpty() || (boolean) JsonPath.read(body, "$.last")) {
                return rows;
            }
        }
    }

    private List<String> allWaitingNames() throws Exception {
        List<String> names = new ArrayList<>();
        for (int page = 0; ; page++) {
            String body = mockMvc.perform(get(ADMIN_SKILLS + "/waiting").param("page", "" + page).with(admin()))
                    .andReturn().getResponse().getContentAsString();
            names.addAll(JsonPath.read(body, "$.skills[*].name"));
            if (JsonPath.read(body, "$.last")) {
                return names;
            }
        }
    }

    /**
     * Makes the first decision in a transaction of its own, sends the second while the first still holds the row,
     * commits once the second waits for it, and returns the second's status.
     */
    private int whileUncommitted(Runnable first, MockHttpServletRequestBuilder second) throws Exception {
        CompletableFuture<Integer> answer = new TransactionTemplate(transactions).execute(transaction -> {
            first.run();
            CompletableFuture<Integer> late = CompletableFuture.supplyAsync(() -> {
                try {
                    return mockMvc.perform(second.with(admin())).andReturn().getResponse().getStatus();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            });
            await().atMost(10, TimeUnit.SECONDS).untilAsserted(() -> assertThat(lockWaiters()).isPositive());
            return late;
        });
        return answer.get(10, TimeUnit.SECONDS);
    }

    private int lockWaiters() {
        // On a connection of its own: the transaction's sees a snapshot of the activity
        return CompletableFuture.supplyAsync(() -> jdbc.queryForObject(
                "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock'", Integer.class)).join();
    }

    private UUID waitingSkill(String name) {
        return skills.addSkill(name, UUID.randomUUID().toString()).id();
    }

    private static String skillName() {
        return "added " + UUID.randomUUID();
    }

    private static RequestPostProcessor admin() {
        return jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"));
    }
}
