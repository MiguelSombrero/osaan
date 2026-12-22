package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.List;

/**
 * The first teams that meet a demand, whether there are more, and the competences that no candidate has at
 * the minimum. A team's members are in name order.
 */
public record Matches(List<List<Candidate>> teams, boolean more, List<RequiredCompetence> unmet) {
}
