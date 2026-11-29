package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.client;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class CompetenceIntegration implements CompetenceDirectoryPort {

    private final String employeeServiceUrl;
    private final String skillCatalogServiceUrl;

    private final RestClient client;

    CompetenceIntegration(
            @Value("${employee.service.url}") String employeeServiceUrl,
            @Value("${skill.service.url}") String skillCatalogServiceUrl,
            RestClient.Builder clientBuilder) {
        this.employeeServiceUrl = employeeServiceUrl;
        this.skillCatalogServiceUrl = skillCatalogServiceUrl;
        this.client = clientBuilder
                .requestInterceptor(new BearerTokenRelayInterceptor())
                .build();
    }

    @Override
    public Optional<Employee> getEmployeeByKeycloakId(String keycloakId) {
        try {
            Employee employee = client.get()
                    .uri(employeeServiceUrl + "/v1/employees/{keycloakId}", keycloakId)
                    .retrieve()
                    .body(Employee.class);

            return Optional.ofNullable(employee);
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        }
    }

    @Override
    public Employee createEmployee(AuthenticatedUser user) {
        Employee employee = new Employee();
        employee.setKeycloakId(user.keycloakId());
        employee.setFirstName(user.firstName());
        employee.setLastName(user.lastName());
        employee.setEmail(user.email());

        return client.post()
                .uri(employeeServiceUrl + "/v1/employees")
                .contentType(MediaType.APPLICATION_JSON)
                .body(employee)
                .retrieve()
                .body(Employee.class);
    }

    @Override
    public Optional<Skill> findSkillById(UUID skillId) {
        try {
            Skill skill = client.get()
                    .uri(skillCatalogServiceUrl + "/v1/skills/{skillId}", skillId)
                    .retrieve()
                    .body(Skill.class);

            // Not ofNullable: an empty answer is a failure, not a skill that is gone
            return Optional.of(skill);
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        }
    }

    @Override
    public Skill findSkillByName(String name) {
        SkillPageResponse response = client.get()
                .uri(skillCatalogServiceUrl + "/v1/skills?query={query}", name)
                .retrieve()
                .body(SkillPageResponse.class);

        if (response == null || response.skills() == null || response.skills().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Skill not found: " + name);
        }

        return response.skills().stream()
                .filter(s -> s.getName().equalsIgnoreCase(name))
                .findFirst()
                .orElse(response.skills().get(0));
    }

    private record SkillPageResponse(List<Skill> skills) {}

    @Retry(name = "competence")
    @CircuitBreaker(name = "competence", fallbackMethod = "getEmployeesFallbackValue")
    @Override
    public List<Employee> getEmployees(List<UUID> employeeIds) {
        String url = UriComponentsBuilder
                .fromUriString(employeeServiceUrl + "/v1/employees")
                .queryParam("employeeIds", employeeIds.toArray())
                .toUriString();

        return client.get().uri(url)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {
                });
    }

    private List<Employee> getEmployeesFallbackValue(List<UUID> employeeIds, CallNotPermittedException ex) {
        log.info("Error fetching employees with ids {}: {}", employeeIds, ex.getMessage());
        return List.of();
    }
}
