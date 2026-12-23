package com.github.miguelsombrero.osaan.project_service.domain;

import java.math.BigDecimal;

/** The share of a person's time a project takes: 0 to 100 in steps of ten. */
public record Allocation(int percent) {

    public static final int STEP = 10;
    public static final int FULL = 100;

    public Allocation {
        if (percent < 0 || percent > FULL || percent % STEP != 0) {
            throw new InvalidAllocationException();
        }
    }

    public static Allocation of(BigDecimal percent) {
        try {
            return new Allocation(percent.intValueExact());
        } catch (ArithmeticException notAWholeNumber) {
            throw new InvalidAllocationException();
        }
    }

    public boolean fits(int allocatedElsewhere) {
        return allocatedElsewhere + percent <= FULL;
    }

    /** Exactly {@value #FULL}% together with the person's other projects is allowed. */
    public void requireRoom(int allocatedElsewhere) {
        if (!fits(allocatedElsewhere)) {
            throw new AllocationCapacityExceededException();
        }
    }
}
