package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.client;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class SkillCatalogClientTest {

    private static final String CATALOG = "http://skill-catalog.test";
    private static final UUID SKILL_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");

    private MockRestServiceServer catalog;
    private SkillCatalogClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        catalog = MockRestServiceServer.bindTo(builder).build();
        client = new SkillCatalogClient(CATALOG, builder);
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void findSkillName_knownSkill_returnsTheNameAndRelaysTheCallersToken() {
        Jwt token = Jwt.withTokenValue("manager-token").header("alg", "RS256").subject("manager").build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(token));
        catalog.expect(requestTo(CATALOG + "/v1/skills/" + SKILL_ID))
                .andExpect(header("Authorization", "Bearer manager-token"))
                .andRespond(withSuccess("{\"id\":\"" + SKILL_ID + "\",\"name\":\"Java\"}", MediaType.APPLICATION_JSON));

        assertThat(client.findSkillName(SKILL_ID)).contains("Java");
    }

    @Test
    void findSkillName_unknownSkill_returnsEmpty() {
        catalog.expect(requestTo(CATALOG + "/v1/skills/" + SKILL_ID)).andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThat(client.findSkillName(SKILL_ID)).isEqualTo(Optional.empty());
    }

    // A failing catalog is not an unknown skill: the subscription must not be refused as one
    @Test
    void findSkillName_catalogFails_throws() {
        catalog.expect(requestTo(CATALOG + "/v1/skills/" + SKILL_ID))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertThatThrownBy(() -> client.findSkillName(SKILL_ID)).isInstanceOf(HttpServerErrorException.class);
    }
}
