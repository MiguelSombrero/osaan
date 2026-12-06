package com.github.miguelsombrero.osaan.competence_matching_service.application.port;

import java.util.Optional;
import java.util.UUID;

public interface SkillCatalogPort {

    /** The skill's current name in the catalog, or empty when the catalog has no such skill. */
    Optional<String> findSkillName(UUID skillId);
}
