package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.client;

import com.github.miguelsombrero.osaan.competence_matching_service.application.port.SkillCatalogPort;
import com.github.miguelsombrero.osaan.core.security.BearerTokenRelayInterceptor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.Optional;
import java.util.UUID;

@Component
class SkillCatalogClient implements SkillCatalogPort {

    private record CatalogSkill(UUID id, String name) {
    }

    private final String skillCatalogUrl;
    private final RestClient client;

    SkillCatalogClient(@Value("${skill.service.url}") String skillCatalogUrl, RestClient.Builder clientBuilder) {
        this.skillCatalogUrl = skillCatalogUrl;
        // The caller's token is the one the catalog is asked with
        this.client = clientBuilder.requestInterceptor(new BearerTokenRelayInterceptor()).build();
    }

    @Override
    public Optional<String> findSkillName(UUID skillId) {
        try {
            CatalogSkill skill = client.get()
                    .uri(skillCatalogUrl + "/v1/skills/{skillId}", skillId)
                    .retrieve()
                    .body(CatalogSkill.class);

            // A 200 without a body is an invalid catalog response
            return Optional.of(skill.name());
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        }
    }
}
