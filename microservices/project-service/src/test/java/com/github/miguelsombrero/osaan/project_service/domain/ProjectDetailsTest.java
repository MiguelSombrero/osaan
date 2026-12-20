package com.github.miguelsombrero.osaan.project_service.domain;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ProjectDetailsTest {

    @Test
    void name_missing_isRejected() {
        assertThatIllegalArgumentException().isThrownBy(() -> new ProjectDetails(null, null));
    }

    @Test
    void description_atLimit_isAccepted() {
        String description = "d".repeat(500);
        assertThat(new ProjectDetails("Delivery", description).description()).isEqualTo(description);
    }

    @Test
    void description_overLimit_isRejected() {
        assertThatIllegalArgumentException().isThrownBy(() -> new ProjectDetails("Delivery", "d".repeat(501)));
    }
}
