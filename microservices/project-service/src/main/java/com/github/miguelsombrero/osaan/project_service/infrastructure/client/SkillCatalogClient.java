package com.github.miguelsombrero.osaan.project_service.infrastructure.client;

import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.core.security.BearerTokenRelayInterceptor;
import com.github.miguelsombrero.osaan.project_service.application.SkillCatalog;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
class SkillCatalogClient implements SkillCatalog {

    private final String skillCatalogUrl;
    private final RestClient client;

    SkillCatalogClient(@Value("${skill.service.url}") String skillCatalogUrl, RestClient.Builder clientBuilder) {
        this.skillCatalogUrl = skillCatalogUrl;
        this.client = clientBuilder.requestInterceptor(new BearerTokenRelayInterceptor()).build();
    }

    record CatalogSkill(UUID id, String name) {
    }

    record SkillPage(List<CatalogSkill> skills, Boolean last) {
    }

    // One request: a project's demands name at most 50 skills, and the catalog answers 100 in a page
    @Override
    public Map<UUID, String> names(Collection<UUID> skillIds) {
        String url = UriComponentsBuilder.fromUriString(skillCatalogUrl + "/v1/skills/by-ids")
                .queryParam("ids", skillIds.toArray())
                .toUriString();
        SkillPage page;
        try {
            page = client.get().uri(url).retrieve().body(SkillPage.class);
        } catch (RestClientException failing) {
            throw new ServiceUnavailableException(failing.getMessage());
        }
        if (page == null || page.skills() == null || !Boolean.TRUE.equals(page.last())) {
            throw new ServiceUnavailableException("skill-catalog-service gave no complete answer");
        }
        return page.skills().stream().collect(Collectors.toMap(CatalogSkill::id, CatalogSkill::name));
    }
}
