package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.project_service.domain.Matches;

/** The teams that meet a demand, with the names of its skills. */
public record DemandTeams(NamedDemand demand, Matches matches) {
}
