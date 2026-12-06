package com.github.miguelsombrero.osaan.competence_profile_service.infrastructure.client;

import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Employee;
import com.github.miguelsombrero.osaan.competence_profile_service.application.model.Skill;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.CompetenceDirectoryPort;
import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.core.security.BearerTokenRelayInterceptor;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class CompetenceIntegration implements CompetenceDirectoryPort {

    private final String employeeServiceUrl;
    private final String skillCatalogServiceUrl;

    private static final int MAX_IDS_PER_REQUEST = 100;

    record SkillPage(List<Skill> skills) {
    }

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

    // The employee is the caller: employee-service takes it from the relayed token
    @Override
    public Employee createEmployee() {
        return client.post()
                .uri(employeeServiceUrl + "/v1/employees")
                .retrieve()
                .body(Employee.class);
    }

    @Override
    public Optional<Skill> findSkillById(UUID skillId) {
        return getCatalogSkill("/v1/skills/{skillId}", skillId);
    }

    @Override
    public List<Skill> findSkillsByIds(Collection<UUID> skillIds) {
        List<Skill> skills = new ArrayList<>();
        // The catalog takes at most MAX_IDS_PER_REQUEST IDs in a request
        List<UUID> remaining = List.copyOf(skillIds);
        for (int from = 0; from < remaining.size(); from += MAX_IDS_PER_REQUEST) {
            List<UUID> ids = remaining.subList(from, Math.min(from + MAX_IDS_PER_REQUEST, remaining.size()));
            String url = UriComponentsBuilder
                    .fromUriString(skillCatalogServiceUrl + "/v1/skills/by-ids")
                    .queryParam("ids", ids.toArray())
                    .toUriString();
            SkillPage page = client.get().uri(url).retrieve().body(SkillPage.class);
            skills.addAll(page.skills());
        }
        return skills;
    }

    @Override
    public Optional<Skill> findSkillByName(String name) {
        return getCatalogSkill("/v1/skills/by-name?name={name}", name);
    }

    private Optional<Skill> getCatalogSkill(String path, Object uriVariable) {
        try {
            Skill skill = client.get()
                    .uri(skillCatalogServiceUrl + path, uriVariable)
                    .retrieve()
                    .body(Skill.class);

            // A 200 without a body is an invalid catalog response.
            return Optional.of(skill);
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        }
    }

    @Retry(name = "competence")
    @CircuitBreaker(name = "competence", fallbackMethod = "getEmployeesCircuitOpen")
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

    /** An empty list would look like "nobody knows the skill": the caller is told employee-service is down. */
    private List<Employee> getEmployeesCircuitOpen(List<UUID> employeeIds, CallNotPermittedException ex) {
        throw new ServiceUnavailableException(ex.getMessage());
    }
}
