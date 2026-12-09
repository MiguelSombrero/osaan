package com.github.miguelsombrero.osaan.core.architecture;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.Architectures.layeredArchitecture;

public class HexagonalArchitectureRules {

    private static final String SERVICE_PACKAGE = "com.github.miguelsombrero.osaan.*.";

    @ArchTest
    static final ArchRule layers = layeredArchitecture()
            .consideringOnlyDependenciesInLayers()
            .layer("API").definedBy(SERVICE_PACKAGE + "api..")
            .layer("Application").definedBy(SERVICE_PACKAGE + "application..")
            .layer("Domain").definedBy(SERVICE_PACKAGE + "domain..")
            .layer("Infrastructure").definedBy(SERVICE_PACKAGE + "infrastructure..")
            .ensureAllClassesAreContainedInArchitectureIgnoring(DescribedPredicate.describe(
                    "a Spring Boot application", type -> type.isAnnotatedWith(SpringBootApplication.class)))
            .whereLayer("Domain").mayNotAccessAnyLayer()
            .whereLayer("Application").mayOnlyAccessLayers("Domain")
            .whereLayer("API").mayOnlyAccessLayers("Application", "Domain");

    /** The layer rule above sees only the services' own packages, so it cannot see a framework's. */
    @ArchTest
    static final ArchRule innerLayersKnowNoWebTypes = noClasses()
            .that().resideInAnyPackage(SERVICE_PACKAGE + "application..", SERVICE_PACKAGE + "domain..")
            .should().dependOnClassesThat().resideInAnyPackage("org.springframework.web..", "org.springframework.http..");
}
