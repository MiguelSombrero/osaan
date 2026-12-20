package com.github.miguelsombrero.osaan.project_service.domain;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AllocationTest {

    @ParameterizedTest
    @ValueSource(strings = {"0", "10", "50", "100", "30.0", "1E+1"})
    void of_tenPointStepFromZeroToHundred_isAccepted(String percent) {
        assertThat(Allocation.of(new BigDecimal(percent)).percent()).isEqualTo(new BigDecimal(percent).intValue());
    }

    @ParameterizedTest
    @ValueSource(strings = {"-10", "5", "10.5", "110", "100.1", "-0.5", "1E+3"})
    void of_outsideTheSteps_isRefused(String percent) {
        assertThatThrownBy(() -> Allocation.of(new BigDecimal(percent)))
                .isInstanceOf(InvalidAllocationException.class);
    }

    @Test
    void requireRoom_exactlyHundredTogether_isAllowed() {
        Allocation.of(new BigDecimal(20)).requireRoom(80);
    }

    @Test
    void requireRoom_overHundredTogether_isRefused() {
        assertThatThrownBy(() -> Allocation.of(new BigDecimal(30)).requireRoom(80))
                .isInstanceOf(AllocationCapacityExceededException.class);
    }

    @Test
    void requireRoom_zeroForPersonFullyAllocatedElsewhere_isAllowed() {
        Allocation.of(BigDecimal.ZERO).requireRoom(100);
    }
}
