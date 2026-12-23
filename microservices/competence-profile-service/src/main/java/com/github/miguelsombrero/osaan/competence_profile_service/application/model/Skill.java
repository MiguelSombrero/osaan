package com.github.miguelsombrero.osaan.competence_profile_service.application.model;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class Skill {
    private UUID id;
    private String name;
    private Boolean approved;

    public Skill(UUID id, String name) {
        this(id, name, null);
    }

    /** A catalog that does not say is one from before approvals: its skills are approved. */
    public boolean approvedUnlessSaidOtherwise() {
        return !Boolean.FALSE.equals(approved);
    }
}
