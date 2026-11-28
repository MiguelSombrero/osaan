package com.github.miguelsombrero.osaan.skill_catalog_service;

import com.github.miguelsombrero.osaan.core.architecture.HexagonalArchitectureRules;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.junit.ArchTests;

@AnalyzeClasses(packagesOf = SkillCatalogServiceApplication.class, importOptions = ImportOption.DoNotIncludeTests.class)
class HexagonalArchitectureTest {

    @ArchTest
    static final ArchTests hexagonalArchitecture = ArchTests.in(HexagonalArchitectureRules.class);
}
