package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.persistence.repository;

import com.github.miguelsombrero.osaan.competence_profile_service.TestcontainersConfiguration;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.RatedCompetence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.repository.CompetenceRepository;
import com.github.miguelsombrero.osaan.core.event.ConditionCases;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.testcontainers.rabbitmq.RabbitMQContainer;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

@SpringBootTest(properties = {
        "app.auth.disabled=true",
        "employee.service.url=http://localhost:0",
        "skill.service.url=http://localhost:0"
})
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class CompetenceRepositoryIT {

    @Autowired
    private ApplicationContext applicationContext;

    @Autowired
    private CompetenceRepository repository;

    // This test imports no RabbitMQ configuration, so its context has no RabbitMQ.
    @Test
    void context_hasNoContainerTheTestDidNotImport() {
        assertThat(applicationContext.getBeanNamesForType(RabbitMQContainer.class)).isEmpty();
    }

    @Test
    void findByEmployeeIdAndSkillId_matchingCompetence_returnsIt() {
        UUID employeeId = UUID.randomUUID();
        UUID skillId = UUID.randomUUID();
        Competence saved = repository.save(new Competence(null, employeeId, skillId, 3));

        Optional<Competence> result = repository.findByEmployeeIdAndSkillId(employeeId, skillId);

        assertThat(result).isPresent();
        assertThat(result.get().getId()).isEqualTo(saved.getId());
        assertThat(result.get().getEmployeeId()).isEqualTo(employeeId);
        assertThat(result.get().getSkillId()).isEqualTo(skillId);
        assertThat(result.get().getRating()).isEqualTo(3);
    }

    @Test
    void findByEmployeeIdAndSkillId_otherEmployeesCompetence_returnsEmpty() {
        UUID skillId = UUID.randomUUID();
        repository.save(new Competence(null, UUID.randomUUID(), skillId, 3));

        Optional<Competence> result = repository.findByEmployeeIdAndSkillId(UUID.randomUUID(), skillId);

        assertThat(result).isEmpty();
    }

    @Test
    void save_duplicateEmployeeSkillPair_isRejected() {
        UUID employeeId = UUID.randomUUID();
        UUID skillId = UUID.randomUUID();
        repository.save(new Competence(null, employeeId, skillId, 3));

        assertThatThrownBy(() -> repository.save(new Competence(null, employeeId, skillId, 5)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void saveAll_pairAlreadySavedByAnotherRequest_updatesItsRatingInsteadOfFailing() {
        UUID employeeId = UUID.randomUUID();
        UUID skillId = UUID.randomUUID();
        Competence first = repository.save(new Competence(null, employeeId, skillId, 3));

        // A request that looked for the pair before the first one saved it has no id to update
        List<Competence> saved = repository.saveAll(List.of(new Competence(null, employeeId, skillId, 5)));

        assertThat(saved).singleElement().satisfies(competence -> {
            assertThat(competence.getId()).isEqualTo(first.getId());
            assertThat(competence.getRating()).isEqualTo(5);
        });
        assertThat(repository.findByEmployeeId(employeeId)).hasSize(1);
    }

    @Test
    void findByEmployeeId_returnsOnlyThatEmployeesCompetences() {
        UUID employeeId = UUID.randomUUID();
        Competence java = repository.save(new Competence(null, employeeId, UUID.randomUUID(), 3));
        Competence docker = repository.save(new Competence(null, employeeId, UUID.randomUUID(), 5));
        repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 5));

        assertThat(repository.findByEmployeeId(employeeId)).containsExactlyInAnyOrder(java, docker);
    }

    @Test
    void findBySkillId_returnsEveryRatingOfThatSkillOnly() {
        UUID skillId = UUID.randomUUID();
        Competence low = repository.save(new Competence(null, UUID.randomUUID(), skillId, 1));
        Competence high = repository.save(new Competence(null, UUID.randomUUID(), skillId, 5));
        repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 5));

        assertThat(repository.findBySkillId(skillId)).containsExactlyInAnyOrder(low, high);
    }

    @Test
    void deleteBySkillId_removesThatSkillOnly() {
        UUID skillId = UUID.randomUUID();
        UUID employeeId = UUID.randomUUID();
        repository.save(new Competence(null, employeeId, skillId, 2));
        repository.save(new Competence(null, UUID.randomUUID(), skillId, 4));
        Competence other = repository.save(new Competence(null, employeeId, UUID.randomUUID(), 5));

        repository.deleteBySkillId(skillId);

        assertThat(repository.findBySkillId(skillId)).isEmpty();
        assertThat(repository.findByEmployeeId(employeeId)).containsExactly(other);
    }

    @Test
    void findLatestRated_ratingChanged_listsThatCompetenceFirst() {
        Competence first = repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 2));
        Competence second = repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 3));

        first.setRating(4);
        repository.save(first);

        assertThat(repository.findLatestRated(null, 2))
                .extracting(RatedCompetence::skillId, RatedCompetence::rating)
                .containsExactly(tuple(first.getSkillId(), 4), tuple(second.getSkillId(), 3));
    }

    @Test
    void findLatestRated_sameRatingSavedAgain_keepsItsPlace() {
        Competence first = repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 2));
        Competence second = repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 3));

        repository.saveAll(List.of(new Competence(null, first.getEmployeeId(), first.getSkillId(), 2)));

        assertThat(repository.findLatestRated(null, 2))
                .extracting(RatedCompetence::skillId)
                .containsExactly(second.getSkillId(), first.getSkillId());
    }

    @Test
    void findLatestRated_excludedEmployee_isLeftOut() {
        Competence other = repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 2));
        Competence own = repository.save(new Competence(null, UUID.randomUUID(), UUID.randomUUID(), 3));

        assertThat(repository.findLatestRated(own.getEmployeeId(), 1))
                .extracting(RatedCompetence::skillId)
                .containsExactly(other.getSkillId());
    }

    // Most seeded rows have no time
    @Test
    void findLatestRated_competenceWithoutATime_isLeftOut() {
        assertThat(repository.findLatestRated(null, 1000))
                .extracting(RatedCompetence::ratedAt)
                .doesNotContainNull();
    }


    @Test
    void findOfEmployeesMeeting_severalConditions_returnsEveryCompetenceOfExactlyThoseWhoMeetAll() {
        UUID java = UUID.randomUUID();
        UUID docker = UUID.randomUUID();
        UUID go = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        UUID meetsAll = UUID.randomUUID();
        UUID meetsAllJustAtTheMinimums = UUID.randomUUID();
        UUID lacksOne = UUID.randomUUID();
        UUID oneTooLow = UUID.randomUUID();
        repository.saveAll(List.of(
                new Competence(null, meetsAll, java, 5), new Competence(null, meetsAll, docker, 4),
                new Competence(null, meetsAll, go, 3), new Competence(null, meetsAll, other, 1),
                new Competence(null, meetsAllJustAtTheMinimums, java, 4), new Competence(null, meetsAllJustAtTheMinimums, docker, 4),
                new Competence(null, meetsAllJustAtTheMinimums, go, 3),
                new Competence(null, lacksOne, java, 5), new Competence(null, lacksOne, docker, 5),
                new Competence(null, oneTooLow, java, 5), new Competence(null, oneTooLow, docker, 3),
                new Competence(null, oneTooLow, go, 5)));

        List<Competence> found = repository.findOfEmployeesMeeting(List.of(
                new SkillCondition(java, 4), new SkillCondition(docker, 4), new SkillCondition(go, 3)));

        assertThat(found).extracting(Competence::getEmployeeId, Competence::getSkillId, Competence::getRating)
                .containsExactlyInAnyOrder(
                        tuple(meetsAll, java, 5), tuple(meetsAll, docker, 4), tuple(meetsAll, go, 3),
                        tuple(meetsAll, other, 1),
                        tuple(meetsAllJustAtTheMinimums, java, 4), tuple(meetsAllJustAtTheMinimums, docker, 4),
                        tuple(meetsAllJustAtTheMinimums, go, 3));
    }

    @Test
    void findMeetingAny_severalConditions_returnsOnlyTheRatingsThatMeetOne() {
        UUID java = UUID.randomUUID();
        UUID docker = UUID.randomUUID();
        UUID meetsBoth = UUID.randomUUID();
        UUID meetsOneAtTheMinimum = UUID.randomUUID();
        UUID meetsNone = UUID.randomUUID();
        repository.saveAll(List.of(
                new Competence(null, meetsBoth, java, 5), new Competence(null, meetsBoth, docker, 3),
                new Competence(null, meetsBoth, UUID.randomUUID(), 5),
                new Competence(null, meetsOneAtTheMinimum, java, 4), new Competence(null, meetsOneAtTheMinimum, docker, 2),
                new Competence(null, meetsNone, java, 3)));

        List<Competence> found = repository.findMeetingAny(List.of(
                new SkillCondition(java, 4), new SkillCondition(docker, 3)));

        assertThat(found).extracting(Competence::getEmployeeId, Competence::getSkillId, Competence::getRating)
                .containsExactlyInAnyOrder(
                        tuple(meetsBoth, java, 5), tuple(meetsBoth, docker, 3), tuple(meetsOneAtTheMinimum, java, 4));
    }

    // The cases the subscription matcher runs too, so a search and a subscription agree on who meets them
    @ParameterizedTest
    @MethodSource("sharedCases")
    void findOfEmployeesMeeting_sharedCase_findsThePersonExactlyWhenTheyMeetTheConditions(ConditionCases testCase) {
        Map<String, UUID> skillIds = new HashMap<>();
        UUID person = UUID.randomUUID();
        testCase.ratings().forEach((skill, rating) -> repository.save(
                new Competence(null, person, skillIds.computeIfAbsent(skill, key -> UUID.randomUUID()), rating)));
        List<SkillCondition> conditions = testCase.conditions().stream()
                .map(c -> new SkillCondition(skillIds.computeIfAbsent(c.skill(), key -> UUID.randomUUID()), c.minRating()))
                .toList();

        List<Competence> found = repository.findOfEmployeesMeeting(conditions);

        assertThat(found.stream().anyMatch(c -> c.getEmployeeId().equals(person))).isEqualTo(testCase.meets());
    }

    static List<ConditionCases> sharedCases() {
        return ConditionCases.load();
    }
}
