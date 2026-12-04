package com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SkillTest {

    @Test
    void create_validName_returnsSkillWithNullIdAndNormalizedName() {
        Skill skill = Skill.create("  Java  ");

        assertThat(skill.id()).isNull();
        assertThat(skill.name()).isEqualTo("java");
    }
}
