package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.project_service.application.Availability;
import com.github.miguelsombrero.osaan.project_service.application.ProjectStaffing;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.AllocationCapacityExceededException;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectFullException;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import com.github.miguelsombrero.osaan.project_service.domain.TeamRefusal;
import com.github.miguelsombrero.osaan.project_service.domain.TeamRefusedException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.dev.test/realms/osaan")
@Import(TestcontainersConfiguration.class)
class StaffingIT {

    // A race that the locks lose is lost only some of the time, so each test runs it many times
    private static final int ROUNDS = 25;

    @Autowired
    private ProjectStaffing staffing;

    @Autowired
    private ProjectRepository projects;

    @Test
    void add_twoOwnersCompeteForTheSamePerson_exactlyOneSucceeds() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            UUID person = UUID.randomUUID();
            Project first = project();
            Project second = project();

            List<Boolean> outcomes = race(
                    () -> tryAdd(first, person, 60),
                    () -> tryAdd(second, person, 60));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(totalOf(person)).isEqualTo(60);
        }
    }

    @Test
    void add_twoRequestsForTheTenthPlace_exactlyOneSucceeds() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            Project project = project();
            IntStream.range(0, 9).forEach(i -> staffing.add(project.id(), project.ownerSubject(), UUID.randomUUID(), new Allocation(0)));

            List<Boolean> outcomes = race(
                    () -> tryAdd(project, UUID.randomUUID(), 0),
                    () -> tryAdd(project, UUID.randomUUID(), 0));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(projects.find(project.id(), project.ownerSubject()).orElseThrow().members()).hasSize(10);
        }
    }

    @Test
    void change_twoOwnersRaiseTheSamePerson_exactlyOneSucceeds() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            UUID person = UUID.randomUUID();
            Project first = project();
            Project second = project();
            staffing.add(first.id(), first.ownerSubject(), person, new Allocation(20));
            staffing.add(second.id(), second.ownerSubject(), person, new Allocation(20));

            List<Boolean> outcomes = race(
                    () -> tryChange(first, person, 60),
                    () -> tryChange(second, person, 60));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(totalOf(person)).isEqualTo(80);
        }
    }

    @Test
    void change_anIncreaseRacesAnAddition_exactlyOneSucceeds() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            UUID person = UUID.randomUUID();
            Project first = project();
            Project second = project();
            staffing.add(first.id(), first.ownerSubject(), person, new Allocation(20));

            List<Boolean> outcomes = race(
                    () -> tryChange(first, person, 60),
                    () -> tryAdd(second, person, 60));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(totalOf(person)).isLessThanOrEqualTo(100);
        }
    }

    @Test
    void change_rejectedIncrease_keepsTheOldAllocation() {
        UUID person = UUID.randomUUID();
        Project first = project();
        Project second = project();
        staffing.add(first.id(), first.ownerSubject(), person, new Allocation(80));
        staffing.add(second.id(), second.ownerSubject(), person, new Allocation(20));

        assertThatThrownBy(() -> staffing.change(second.id(), second.ownerSubject(), person, new Allocation(30)))
                .isInstanceOf(AllocationCapacityExceededException.class);

        assertThat(allocationIn(second, person)).isEqualTo(20);
    }

    @Test
    void releasingAllocation_changeDownRemoveAndProjectDelete_freeExactlyThatCapacity() {
        UUID person = UUID.randomUUID();
        Project first = project();
        Project second = project();
        Project third = project();
        staffing.add(first.id(), first.ownerSubject(), person, new Allocation(50));
        staffing.add(second.id(), second.ownerSubject(), person, new Allocation(30));
        staffing.add(third.id(), third.ownerSubject(), person, new Allocation(20));
        assertThat(freeFor(person)).isZero();

        staffing.change(first.id(), first.ownerSubject(), person, new Allocation(40));
        assertThat(freeFor(person)).isEqualTo(10);

        staffing.remove(second.id(), second.ownerSubject(), person);
        assertThat(freeFor(person)).isEqualTo(40);

        assertThat(projects.delete(first.id(), first.ownerSubject())).isTrue();
        assertThat(freeFor(person)).isEqualTo(80);
        assertThat(projects.find(first.id(), first.ownerSubject())).isEmpty();
    }

    @Test
    void add_afterAProjectIsFull_removingOneMakesRoom() {
        Project project = project();
        List<UUID> people = IntStream.range(0, 10).mapToObj(i -> UUID.randomUUID()).toList();
        people.forEach(person -> staffing.add(project.id(), project.ownerSubject(), person, new Allocation(10)));
        assertThatThrownBy(() -> staffing.add(project.id(), project.ownerSubject(), UUID.randomUUID(), new Allocation(10)))
                .isInstanceOf(ProjectFullException.class);

        staffing.remove(project.id(), project.ownerSubject(), people.getFirst());

        staffing.add(project.id(), project.ownerSubject(), UUID.randomUUID(), new Allocation(10));
    }

    @Test
    void addTeam_everyoneHasRoom_addsThemAll() {
        Project project = project();
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();

        staffing.addTeam(project.id(), project.ownerSubject(), List.of(member(first, 40), member(second, 0)));

        assertThat(projects.find(project.id(), project.ownerSubject()).orElseThrow().members())
                .containsExactlyInAnyOrder(member(first, 40), member(second, 0));
    }

    @Test
    void addTeam_onePersonOverHundred_addsNobodyAndNamesThem() {
        Project project = project();
        UUID free = UUID.randomUUID();
        UUID booked = UUID.randomUUID();
        Project other = project();
        staffing.add(other.id(), other.ownerSubject(), booked, new Allocation(80));

        assertThatThrownBy(() -> staffing.addTeam(project.id(), project.ownerSubject(),
                List.of(member(free, 30), member(booked, 30))))
                .isInstanceOfSatisfying(TeamRefusedException.class, refused -> assertThat(refused.refusals())
                        .containsExactly(new TeamRefusal(booked, TeamRefusal.Reason.CAPACITY_EXCEEDED, 20)));
        assertThat(projects.find(project.id(), project.ownerSubject()).orElseThrow().members()).isEmpty();
    }

    @Test
    void addTeam_onePersonAlreadyInTheProjectAndOneOverHundred_addsNobodyAndNamesBoth() {
        Project project = project();
        UUID fresh = UUID.randomUUID();
        UUID member = UUID.randomUUID();
        UUID booked = UUID.randomUUID();
        Project other = project();
        staffing.add(project.id(), project.ownerSubject(), member, new Allocation(10));
        staffing.add(other.id(), other.ownerSubject(), booked, new Allocation(100));

        assertThatThrownBy(() -> staffing.addTeam(project.id(), project.ownerSubject(),
                List.of(member(fresh, 30), member(member, 30), member(booked, 30))))
                .isInstanceOfSatisfying(TeamRefusedException.class, refused -> assertThat(refused.refusals())
                        .containsExactly(new TeamRefusal(member, TeamRefusal.Reason.ALREADY_IN_PROJECT, 100),
                                new TeamRefusal(booked, TeamRefusal.Reason.CAPACITY_EXCEEDED, 0)));
        assertThat(projects.find(project.id(), project.ownerSubject()).orElseThrow().members())
                .containsExactly(member(member, 10));
    }

    @Test
    void addTeam_moreThanThePlacesLeft_addsNobody() {
        Project project = project();
        IntStream.range(0, 9).forEach(i -> staffing.add(project.id(), project.ownerSubject(), UUID.randomUUID(), new Allocation(0)));

        assertThatThrownBy(() -> staffing.addTeam(project.id(), project.ownerSubject(),
                List.of(member(UUID.randomUUID(), 0), member(UUID.randomUUID(), 0))))
                .isInstanceOf(ProjectFullException.class);
        assertThat(projects.find(project.id(), project.ownerSubject()).orElseThrow().members()).hasSize(9);
    }

    @Test
    void addTeam_twoOwnersTakeTheSamePeopleInOppositeOrders_exactlyOneTeamIsIn() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            UUID one = UUID.randomUUID();
            UUID two = UUID.randomUUID();
            Project first = project();
            Project second = project();

            List<Boolean> outcomes = race(
                    () -> tryAddTeam(first, member(one, 60), member(two, 60)),
                    () -> tryAddTeam(second, member(two, 60), member(one, 60)));

            assertThat(outcomes).containsExactlyInAnyOrder(true, false);
            assertThat(totalOf(one)).isEqualTo(60);
            assertThat(totalOf(two)).isEqualTo(60);
        }
    }

    private static Member member(UUID person, int percent) {
        return new Member(person, new Allocation(percent));
    }

    private boolean tryAddTeam(Project project, Member... team) {
        try {
            staffing.addTeam(project.id(), project.ownerSubject(), List.of(team));
            return true;
        } catch (TeamRefusedException refused) {
            return false;
        }
    }

    private Project project() {
        return projects.create(UUID.randomUUID().toString(), new ProjectDetails("Project " + UUID.randomUUID(), null));
    }

    private boolean tryAdd(Project project, UUID person, int percent) {
        try {
            staffing.add(project.id(), project.ownerSubject(), person, new Allocation(percent));
            return true;
        } catch (AllocationCapacityExceededException | ProjectFullException refused) {
            return false;
        }
    }

    private boolean tryChange(Project project, UUID person, int percent) {
        try {
            staffing.change(project.id(), project.ownerSubject(), person, new Allocation(percent));
            return true;
        } catch (AllocationCapacityExceededException refused) {
            return false;
        }
    }

    private int freeFor(UUID person) {
        return staffing.availability(List.of(person)).stream().map(Availability::free).findFirst().orElseThrow();
    }

    private int totalOf(UUID person) {
        return Allocation.FULL - freeFor(person);
    }

    private int allocationOf(List<Member> members, UUID person) {
        return members.stream().filter(member -> member.employeeId().equals(person)).findFirst().orElseThrow()
                .allocation().percent();
    }

    private int allocationIn(Project project, UUID person) {
        return allocationOf(projects.find(project.id(), project.ownerSubject()).orElseThrow().members(), person);
    }

    /** Starts every task together and answers with whether each one succeeded. */
    private static List<Boolean> race(Callable<Boolean>... tasks) throws Exception {
        CountDownLatch ready = new CountDownLatch(tasks.length);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(tasks.length)) {
            List<Future<Boolean>> futures = new ArrayList<>();
            for (Callable<Boolean> task : tasks) {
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
