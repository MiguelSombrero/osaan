package com.github.miguelsombrero.osaan.project_service;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

// Not @ComponentScan: that would drop the filter keeping test configurations out of the scan.
@SpringBootApplication(scanBasePackages = "com.github.miguelsombrero.osaan")
public class ProjectServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(ProjectServiceApplication.class, args);
    }

}
