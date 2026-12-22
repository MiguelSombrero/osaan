package com.github.miguelsombrero.osaan.project_service.application;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** The skills, which belong to skill-catalog-service. */
public interface SkillCatalog {

    /**
     * The names of these skills, at most 100 of them. An ID the catalog has no skill for is left out. When the
     * catalog gives no complete answer this throws, since a missing name would say that the skill is deleted.
     */
    Map<UUID, String> names(Collection<UUID> skillIds);
}
