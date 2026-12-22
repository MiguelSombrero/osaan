package com.github.miguelsombrero.osaan.project_service.infrastructure.client;

import com.github.miguelsombrero.osaan.core.security.BearerTokenRelayInterceptor;
import com.github.miguelsombrero.osaan.core.exception.ServiceUnavailableException;
import com.github.miguelsombrero.osaan.project_service.application.CompetenceDirectory;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
class CompetenceProfileClient implements CompetenceDirectory {

    private final String competenceServiceUrl;
    private final RestClient client;

    CompetenceProfileClient(@Value("${competence.service.url}") String competenceServiceUrl, RestClient.Builder clientBuilder) {
        this.competenceServiceUrl = competenceServiceUrl;
        this.client = clientBuilder.requestInterceptor(new BearerTokenRelayInterceptor()).build();
    }

    record Rating(UUID skillId, int rating) {
    }

    record Holder(UUID employeeId, List<Rating> ratings) {
    }

    @Override
    public Map<UUID, Map<UUID, Integer>> holders(List<RequiredCompetence> competences) {
        String url = UriComponentsBuilder.fromUriString(competenceServiceUrl + "/v1/competences/holders")
                .queryParam("condition", competences.stream()
                        .map(competence -> competence.skillId() + ":" + competence.minimumRating())
                        .toArray())
                .toUriString();
        List<Holder> holders;
        try {
            holders = client.get().uri(url).retrieve().body(new ParameterizedTypeReference<>() {
            });
        } catch (HttpServerErrorException failing) {
            throw new ServiceUnavailableException(failing.getMessage());
        }
        if (holders == null) {
            throw new ServiceUnavailableException("competence-profile-service answered without a body");
        }
        return holders.stream().collect(Collectors.toMap(Holder::employeeId,
                holder -> holder.ratings().stream().collect(Collectors.toMap(Rating::skillId, Rating::rating))));
    }
}
