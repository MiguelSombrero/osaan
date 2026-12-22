package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.project_service.domain.Demand;

import java.util.Map;
import java.util.UUID;

/** A demand and the current names of its skills. */
public record NamedDemand(Demand demand, Map<UUID, String> skillNames) {
}
