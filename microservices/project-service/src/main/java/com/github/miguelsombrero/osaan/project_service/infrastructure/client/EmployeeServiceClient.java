package com.github.miguelsombrero.osaan.project_service.infrastructure.client;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.core.security.BearerTokenRelayInterceptor;
import com.github.miguelsombrero.osaan.project_service.application.EmployeeDirectory;
import com.github.miguelsombrero.osaan.project_service.application.Person;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Service
class EmployeeServiceClient implements EmployeeDirectory {

    // Keeps the address short: a request carries every ID
    private static final int MAX_IDS_PER_REQUEST = 100;

    private final String employeeServiceUrl;
    private final RestClient client;

    EmployeeServiceClient(@Value("${employee.service.url}") String employeeServiceUrl, RestClient.Builder clientBuilder) {
        this.employeeServiceUrl = employeeServiceUrl;
        this.client = clientBuilder.requestInterceptor(new BearerTokenRelayInterceptor()).build();
    }

    record EmployeeResponse(UUID id, String firstName, String lastName) {
    }

    @Override
    public List<Person> find(Collection<UUID> employeeIds) {
        List<UUID> remaining = employeeIds.stream().distinct().toList();
        List<Person> people = new ArrayList<>();
        for (int from = 0; from < remaining.size(); from += MAX_IDS_PER_REQUEST) {
            List<UUID> ids = remaining.subList(from, Math.min(from + MAX_IDS_PER_REQUEST, remaining.size()));
            String url = UriComponentsBuilder.fromUriString(employeeServiceUrl + "/v1/employees")
                    .queryParam("employeeIds", ids.toArray())
                    .toUriString();
            List<EmployeeResponse> employees;
            try {
                employees = client.get().uri(url).retrieve().body(new ParameterizedTypeReference<>() {
                });
            } catch (HttpServerErrorException failing) {
                throw new ServiceUnavailableException(failing.getMessage());
            }
            if (employees == null) {
                throw new ServiceUnavailableException("employee-service answered without a body");
            }
            employees.forEach(employee -> people.add(new Person(employee.id(), employee.firstName(), employee.lastName())));
        }
        return people;
    }
}
