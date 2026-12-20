package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.domain.DuplicateProjectNameException;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan")
@Import(TestcontainersConfiguration.class)
class ProjectRepositoryIT {

    @Autowired
    private ProjectRepository repository;

    @Test
    void create_competingCaseAndSpaceVariants_onlyOneSucceeds() throws Exception {
        String owner = owner();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<Boolean> first = executor.submit(() -> tryCreate(owner, "  Launch", ready, start));
            Future<Boolean> second = executor.submit(() -> tryCreate(owner, "launch  ", ready, start));
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();

            assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(true, false);
        }
        assertThat(repository.findByOwner(owner)).hasSize(1);
    }

    @Test
    void update_validDetails_persistBothFields() {
        String owner = owner();
        Project project = repository.create(owner, new ProjectDetails("Launch", null));
        ProjectDetails changed = new ProjectDetails("Ship", "Deployment");
        Project expected = new Project(project.id(), owner, changed, List.of());

        assertThat(repository.update(project.id(), owner, changed)).contains(expected);
        assertThat(repository.find(project.id(), owner)).contains(expected);
    }

    @Test
    void update_conflictingName_preservesStoredDetails() {
        String owner = owner();
        repository.create(owner, new ProjectDetails("Launch", null));
        Project original = repository.create(owner, new ProjectDetails("Plan", "Original"));

        assertThatThrownBy(() -> repository.update(original.id(), owner, new ProjectDetails("  LAUNCH ", "Changed")))
                .isInstanceOf(DuplicateProjectNameException.class);
        assertThat(repository.find(original.id(), owner)).contains(original);
    }

    @Test
    void create_otherOwnerOrAfterDeletion_canReuseName() {
        String owner = owner();
        String other = owner();
        Project first = repository.create(owner, new ProjectDetails("Launch", null));

        assertThat(repository.create(other, new ProjectDetails("launch", null)).ownerSubject()).isEqualTo(other);
        assertThat(repository.delete(first.id(), owner)).isTrue();
        assertThat(repository.create(owner, new ProjectDetails("LAUNCH", null)).id()).isNotEqualTo(first.id());
    }

    @Test
    void findByOwner_multipleOwners_returnsOnlyRequestedProjects() {
        String owner = owner();
        Project first = repository.create(owner, new ProjectDetails("Launch", null));
        Project second = repository.create(owner, new ProjectDetails("Plan", null));
        repository.create(owner(), new ProjectDetails("Launch", null));

        assertThat(repository.findByOwner(owner)).containsExactlyInAnyOrder(first, second);
    }

    @Test
    void projectById_anotherOwner_cannotReadUpdateOrDelete() {
        String owner = owner();
        String other = owner();
        Project project = repository.create(owner, new ProjectDetails("Launch", null));

        assertThat(repository.find(project.id(), other)).isEmpty();
        assertThat(repository.update(project.id(), other, new ProjectDetails("Overwritten", null))).isEmpty();
        assertThat(repository.delete(project.id(), other)).isFalse();
        assertThat(repository.find(project.id(), owner)).contains(project);
    }

    private boolean tryCreate(String owner, String name, CountDownLatch ready, CountDownLatch start)
            throws InterruptedException {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Concurrent creates did not start");
        }
        try {
            repository.create(owner, new ProjectDetails(name, null));
            return true;
        } catch (DuplicateProjectNameException conflict) {
            return false;
        }
    }

    private static String owner() {
        return UUID.randomUUID().toString();
    }
}
