package com.github.miguelsombrero.osaan.project_service.domain;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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

    /**
     * What is still missing once someone with these ratings by skill is in: the competences they do not meet, for
     * one person less, or as many as there are competences left when that is fewer.
     */
    public DemandTerms narrowedBy(Map<UUID, Integer> ratings) {
        List<RequiredCompetence> missing = competences.stream()
                .filter(competence -> ratings.getOrDefault(competence.skillId(), 0) < competence.minimumRating())
                .toList();
        if (missing.isEmpty()) {
            throw new AllCompetencesMetException();
        }
        if (missing.size() == competences.size()) {
            throw new NoCompetenceMetException();
        }
        return new DemandTerms(missing, Math.max(1, Math.min(people - 1, missing.size())));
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
