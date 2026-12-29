package com.github.miguelsombrero.osaan.core.exception;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public class UnknownSkillException extends RuntimeException {
    public static final String TYPE = "urn:osaan:problem:unknown-skill";
    private final List<UUID> missingSkillIds;

    public UnknownSkillException(Collection<UUID> missingSkillIds) {
        super("One or more skills are missing from the catalog");
        this.missingSkillIds = List.copyOf(missingSkillIds);
    }

    public List<UUID> missingSkillIds() {
        return missingSkillIds;
    }
}
