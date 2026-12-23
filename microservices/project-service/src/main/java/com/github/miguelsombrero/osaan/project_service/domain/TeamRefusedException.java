package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.List;

/** Nobody of the team was added: {@link #refusals} names everyone concerned. */
public class TeamRefusedException extends RuntimeException {

    private final transient List<TeamRefusal> refusals;

    public TeamRefusedException(List<TeamRefusal> refusals) {
        this.refusals = List.copyOf(refusals);
    }

    public List<TeamRefusal> refusals() {
        return refusals;
    }
}
