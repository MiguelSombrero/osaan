package com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity;

import java.time.Instant;

/** A skill waiting for an admin's decision, and when its user added it. */
public record WaitingSkill(Skill skill, Instant addedAt) {
}
