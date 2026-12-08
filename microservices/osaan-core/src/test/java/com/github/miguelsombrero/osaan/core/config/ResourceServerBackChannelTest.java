package com.github.miguelsombrero.osaan.core.config;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.Environment;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidationException;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * k3d gives a service two addresses for one realm: the issuer that browsers see, and an
 * in-cluster one to fetch the signing keys from. The real decoder Spring Boot builds from the
 * shared settings must read the keys from the second and accept only the first as the issuer.
 */
class ResourceServerBackChannelTest {

    private static final String PUBLIC_ISSUER = "https://keycloak.public.invalid/realms/osaan";
    private static final String JWT = "spring.security.oauth2.resourceserver.jwt.";

    private static RSAKey key;
    private static HttpServer keys;
    private static String backChannel;
    private static JwtDecoder decoder;

    @BeforeAll
    static void serveTheKeys() throws JOSEException, IOException {
        key = new RSAKeyGenerator(2048).keyID("realm-key").generate();
        byte[] jwks = new JWKSet(key.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
        keys = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        keys.createContext("/certs", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, jwks.length);
            exchange.getResponseBody().write(jwks);
            exchange.close();
        });
        keys.start();
        backChannel = "http://127.0.0.1:" + keys.getAddress().getPort();

        Environment settings = ServiceConfiguration.load(Map.of(
                "SPRING_CONFIG_IMPORT", "classpath:osaan-defaults.yaml",
                "ISSUER_URI", PUBLIC_ISSUER,
                "JWK_SET_URI", backChannel + "/certs"));
        String[] properties = Stream.of("issuer-uri", "jwk-set-uri", "audiences[0]")
                .map(name -> JWT + name + "=" + settings.getProperty(JWT + name))
                .toArray(String[]::new);
        new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(OAuth2ResourceServerAutoConfiguration.class))
                .withPropertyValues(properties)
                .run(context -> decoder = context.getBean(JwtDecoder.class));
    }

    @AfterAll
    static void stopServing() {
        keys.stop(0);
    }

    @Test
    void decode_tokenOfThePublicIssuer_isAcceptedWithKeysFromTheBackChannel() throws JOSEException {
        assertThat(decoder.decode(token(PUBLIC_ISSUER)).getSubject()).isEqualTo("anna-subject");
    }

    @Test
    void decode_tokenNamingTheBackChannelAsIssuer_isRejected() throws JOSEException {
        String token = token(backChannel);

        assertThatThrownBy(() -> decoder.decode(token))
                .isInstanceOf(JwtValidationException.class)
                .hasMessageContaining("iss");
    }

    private static String token(String issuer) throws JOSEException {
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(),
                new JWTClaimsSet.Builder()
                        .issuer(issuer)
                        .subject("anna-subject")
                        .audience("osaan-services")
                        .expirationTime(Date.from(Instant.now().plusSeconds(300)))
                        .build());
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }
}
