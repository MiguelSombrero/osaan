package com.github.miguelsombrero.osaan.skill_catalog_service.domain.exception;

/** The skill is no longer waiting: an approval holds, so it can be neither rejected nor renamed. */
public class SkillAlreadyApprovedException extends RuntimeException {
}
