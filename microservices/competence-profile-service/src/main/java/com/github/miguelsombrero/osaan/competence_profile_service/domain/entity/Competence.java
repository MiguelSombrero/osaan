package com.github.miguelsombrero.osaan.competence_profile_service.domain.entity;

import lombok.Data;

import java.util.UUID;

@Data
public final class Competence {
    private UUID id;
    private UUID employeeId;
    private UUID skillId;
    private int rating;

    public Competence(UUID id, UUID employeeId, UUID skillId, int rating) {
        this.id = id;
        this.employeeId = employeeId;
        this.skillId = skillId;
        setRating(rating);
    }

    public void setRating(int rating) {
        if (rating < 1 || rating > 5) {
            throw new IllegalArgumentException("A rating is from 1 to 5");
        }
        this.rating = rating;
    }
}
