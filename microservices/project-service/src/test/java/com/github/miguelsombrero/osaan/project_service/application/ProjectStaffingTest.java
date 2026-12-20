package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.AllocationCapacityExceededException;
import com.github.miguelsombrero.osaan.project_service.domain.EmployeeAlreadyInProjectException;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectFullException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProjectStaffingTest {

    private static final String MIKKO = "mikko";
    private static final String SARI = "sari";
    private static final UUID JARI = UUID.randomUUID();
    private static final UUID KAISA = UUID.randomUUID();
    private static final UUID TIMO = UUID.randomUUID();

    private FakeStaffingRepository repository;
    private ProjectStaffing staffing;

    @BeforeEach
    void setUp() {
        repository = new FakeStaffingRepository();
        staffing = new ProjectStaffing(repository);
    }

    @Test
    void add_theProductOwnersTwoProjects_areAllowedAndEachPersonIsRefusedTenMore() {
        UUID projectA = repository.project(MIKKO);
        UUID projectB = repository.project(SARI);
        UUID projectC = repository.project("anna");

        staffing.add(projectA, MIKKO, JARI, allocation(100));
        staffing.add(projectA, MIKKO, KAISA, allocation(80));
        staffing.add(projectA, MIKKO, TIMO, allocation(50));
        staffing.add(projectB, SARI, KAISA, allocation(20));
        staffing.add(projectB, SARI, TIMO, allocation(50));

        for (UUID person : List.of(JARI, KAISA, TIMO)) {
            assertThatThrownBy(() -> staffing.add(projectC, "anna", person, allocation(10)))
                    .isInstanceOf(AllocationCapacityExceededException.class);
        }
        assertThat(repository.allocationOf(projectB, KAISA)).isEqualTo(20);
    }

    @Test
    void add_fullyAllocatedElsewhereAtZero_takesAPlaceTowardTen() {
        UUID elsewhere = repository.project(SARI);
        UUID project = repository.project(MIKKO);
        staffing.add(elsewhere, SARI, JARI, allocation(100));

        staffing.add(project, MIKKO, JARI, allocation(0));
        IntStream.range(0, 9).forEach(i -> staffing.add(project, MIKKO, UUID.randomUUID(), allocation(0)));

        assertThat(repository.allocationOf(project, JARI)).isZero();
        assertThatThrownBy(() -> staffing.add(project, MIKKO, UUID.randomUUID(), allocation(0)))
                .isInstanceOf(ProjectFullException.class);
    }

    @Test
    void add_samePersonTwice_isRefusedAndKeepsTheFirstAllocation() {
        UUID project = repository.project(MIKKO);
        staffing.add(project, MIKKO, JARI, allocation(40));

        assertThatThrownBy(() -> staffing.add(project, MIKKO, JARI, allocation(10)))
                .isInstanceOf(EmployeeAlreadyInProjectException.class);
        assertThat(repository.allocationOf(project, JARI)).isEqualTo(40);
    }

    @Test
    void change_increaseOverHundredTogether_isRefusedAndKeepsTheOldAllocation() {
        UUID projectA = repository.project(MIKKO);
        UUID projectB = repository.project(SARI);
        staffing.add(projectA, MIKKO, KAISA, allocation(80));
        staffing.add(projectB, SARI, KAISA, allocation(20));

        assertThatThrownBy(() -> staffing.change(projectB, SARI, KAISA, allocation(30)))
                .isInstanceOf(AllocationCapacityExceededException.class);
        assertThat(repository.allocationOf(projectB, KAISA)).isEqualTo(20);
    }

    @Test
    void change_downThenAnotherProjectUsesTheFreedCapacity() {
        UUID projectA = repository.project(MIKKO);
        UUID projectB = repository.project(SARI);
        staffing.add(projectA, MIKKO, KAISA, allocation(80));
        staffing.add(projectB, SARI, KAISA, allocation(20));

        staffing.change(projectA, MIKKO, KAISA, allocation(50));
        staffing.change(projectB, SARI, KAISA, allocation(50));

        assertThat(repository.allocationOf(projectB, KAISA)).isEqualTo(50);
    }

    @ParameterizedTest
    @ValueSource(strings = {"add", "change", "remove"})
    void write_projectOfAnotherOwner_isNotFound(String write) {
        UUID project = repository.project(MIKKO);
        staffing.add(project, MIKKO, JARI, allocation(10));

        assertThatThrownBy(() -> {
            switch (write) {
                case "add" -> staffing.add(project, SARI, KAISA, allocation(10));
                case "change" -> staffing.change(project, SARI, JARI, allocation(20));
                default -> staffing.remove(project, SARI, JARI);
            }
        }).isInstanceOf(ResourceNotFoundException.class);
        assertThat(repository.allocationOf(project, JARI)).isEqualTo(10);
    }

    @Test
    void changeAndRemove_personNotInTheProject_areNotFound() {
        UUID project = repository.project(MIKKO);

        assertThatThrownBy(() -> staffing.change(project, MIKKO, JARI, allocation(10)))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> staffing.remove(project, MIKKO, JARI))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    private static Allocation allocation(int percent) {
        return new Allocation(percent);
    }
}
