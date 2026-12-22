package com.github.miguelsombrero.osaan.project_service.domain;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;

/**
 * What a demand asks for: competences, and the most people who may share them. The competences are kept
 * sorted by skill, so that two demands for the same are equal whatever order they were given in.
 */
public record DemandTerms(List<RequiredCompetence> competences, int people) {

    public static final int MAX_COMPETENCES = 5;

    public DemandTerms {
        if (competences.isEmpty() || competences.size() > MAX_COMPETENCES) {
            throw new CompetenceCountException();
        }
        if (competences.stream().map(RequiredCompetence::skillId).distinct().count() < competences.size()) {
            throw new RepeatedSkillException();
        }
        if (people < 1) {
            throw new InvalidPeopleException();
        }
        if (people > competences.size()) {
            throw new TooManyPeopleException();
        }
        competences = competences.stream().sorted(Comparator.comparing(RequiredCompetence::skillId)).toList();
    }

    /** A demand that names no number of people is for one. */
    public static DemandTerms of(List<RequiredCompetence> competences, BigDecimal people) {
        try {
            return new DemandTerms(competences, people == null ? 1 : people.intValueExact());
        } catch (ArithmeticException notAWholeNumber) {
            throw new InvalidPeopleException();
        }
    }
}
