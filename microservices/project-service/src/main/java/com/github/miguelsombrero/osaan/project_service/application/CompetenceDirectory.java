package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The ratings, which belong to competence-profile-service. */
public interface CompetenceDirectory {

    /**
     * Everyone who meets at least one of these competences, with their rating by skill for those they meet. When
     * competence-profile-service does not answer this throws, since an empty answer would say that nobody does.
     */
    Map<UUID, Map<UUID, Integer>> holders(List<RequiredCompetence> competences);
}
