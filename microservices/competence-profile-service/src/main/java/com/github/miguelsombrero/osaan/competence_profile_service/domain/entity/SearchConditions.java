package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import java.util.List;

/** What a search asks of a person: one to five conditions, each skill once. */
public record SearchConditions(List<SkillCondition> conditions) {

    private static final int MAX_CONDITIONS = 5;

    public SearchConditions {
        if (conditions.isEmpty() || conditions.size() > MAX_CONDITIONS) {
            throw new IllegalArgumentException("A search has one to " + MAX_CONDITIONS + " conditions");
        }
        if (conditions.stream().map(SkillCondition::skillId).distinct().count() < conditions.size()) {
            throw new IllegalArgumentException("A skill is listed twice");
        }
        conditions = List.copyOf(conditions);
    }
}
