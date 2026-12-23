package com.github.miguelsombrero.osaan.competence_profile_service.application.service;

import java.text.Collator;
import java.util.Locale;

final class NameOrder {

    // Names are ordered as a Finnish reader does: ä and ö after z, case ignored first
    static final Collator FINNISH = Collator.getInstance(Locale.of("fi"));

    private NameOrder() {
    }
}
