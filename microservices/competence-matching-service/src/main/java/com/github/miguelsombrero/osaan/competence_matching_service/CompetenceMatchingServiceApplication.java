package com.github.miguelsombrero.osaan.competence_matching_service;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

// scanBasePackages, not @ComponentScan: that would drop the filter keeping
// test configurations out of the scan. The base package reaches osaan-core.
@SpringBootApplication(scanBasePackages = "com.github.miguelsombrero.osaan")
public class CompetenceMatchingServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(CompetenceMatchingServiceApplication.class, args);
    }

}
