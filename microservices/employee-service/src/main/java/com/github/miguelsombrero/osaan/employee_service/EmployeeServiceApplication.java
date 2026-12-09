package com.github.miguelsombrero.osaan.employee_service;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

// Not @ComponentScan: that would drop the filter keeping test configurations out of the scan.
@SpringBootApplication(scanBasePackages = "com.github.miguelsombrero.osaan")
public class EmployeeServiceApplication {

    public static void main(String[] args) {
        SpringApplication.run(EmployeeServiceApplication.class, args);
    }

}
