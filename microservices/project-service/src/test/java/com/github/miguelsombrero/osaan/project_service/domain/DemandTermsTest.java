package com.github.miguelsombrero.osaan.project_service.domain;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DemandTermsTest {

    private static final UUID JAVA = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PYTHON = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private static final UUID SCRUM = UUID.fromString("10000000-0000-0000-0000-000000000003");

    @Test
    void narrowedBy_someoneWithJavaAndScrum_leavesPythonForOnePerson() {
        Map<UUID, Integer> jari = Map.of(JAVA, 4, PYTHON, 3, SCRUM, 4);

        assertThat(demand(3).narrowedBy(jari)).isEqualTo(terms(1, PYTHON));
    }

    @Test
    void narrowedBy_fewerPeopleThanCompetencesLeft_isOnePersonLess() {
        assertThat(demand(2).narrowedBy(Map.of(JAVA, 5))).isEqualTo(terms(1, PYTHON, SCRUM));
    }

    @Test
    void narrowedBy_morePeopleThanCompetencesLeft_isAsManyAsAreLeft() {
        assertThat(demand(3).narrowedBy(Map.of(JAVA, 4, PYTHON, 4))).isEqualTo(terms(1, SCRUM));
    }

    // A team of one person could not otherwise be asked for: a demand is for at least one
    @Test
    void narrowedBy_aDemandForOnePerson_staysForOne() {
        assertThat(demand(1).narrowedBy(Map.of(JAVA, 4))).isEqualTo(terms(1, PYTHON, SCRUM));
    }

    @Test
    void narrowedBy_everyCompetenceMet_isRefused() {
        assertThatThrownBy(() -> demand(3).narrowedBy(Map.of(JAVA, 4, PYTHON, 5, SCRUM, 4)))
                .isInstanceOf(AllCompetencesMetException.class);
    }

    @Test
    void narrowedBy_noCompetenceAtItsMinimum_isRefused() {
        assertThatThrownBy(() -> demand(3).narrowedBy(Map.of(JAVA, 3)))
                .isInstanceOf(NoCompetenceMetException.class);
    }

    private static DemandTerms demand(int people) {
        return terms(people, JAVA, PYTHON, SCRUM);
    }

    private static DemandTerms terms(int people, UUID... skills) {
        return new DemandTerms(List.of(skills).stream().map(skill -> new RequiredCompetence(skill, 4)).toList(), people);
    }
}
