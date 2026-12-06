package com.github.miguelsombrero.osaan.core.config;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.interfaces.RSAPrivateKey;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * The token check as the services get it from the shared settings: the real decoder Spring Boot
 * builds, fed the shared file's audience, rejects a token that the realm issued to
 * someone else.
 */
class ResourceServerAudienceTest {

    // What the realm gives the UI clients' tokens
    private static final String SERVICES_AUDIENCE = "osaan-services";
    private static final String AUDIENCES = "spring.security.oauth2.resourceserver.jwt.audiences";

    private static KeyPair keys;

    @TempDir
    static Path directory;

    @BeforeAll
    static void generateKeys() throws NoSuchAlgorithmException {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        keys = generator.generateKeyPair();
    }

    @Test
    void decode_tokenForTheServices_isAccepted() throws Exception {
        String token = token(claims -> claims.audience(List.of("account", SERVICES_AUDIENCE)));

        assertThat(decode(token).getSubject()).isEqualTo("anna-subject");
    }

    @Test
    void decode_tokenForAnotherClient_isRejected() throws Exception {
        String token = token(claims -> claims.audience("account"));

        assertThatThrownBy(() -> decode(token)).isInstanceOf(BadJwtException.class);
    }

    @Test
    void decode_tokenWithoutAudience_isRejected() throws Exception {
        String token = token(claims -> { });

        assertThatThrownBy(() -> decode(token)).isInstanceOf(BadJwtException.class);
    }

    private static JWTClaimsSet.Builder baseClaims() {
        return new JWTClaimsSet.Builder()
                .subject("anna-subject")
                .expirationTime(Date.from(Instant.now().plusSeconds(300)));
    }

    private static String token(Consumer<JWTClaimsSet.Builder> audience) throws JOSEException {
        JWTClaimsSet.Builder claims = baseClaims();
        audience.accept(claims);
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims.build());
        jwt.sign(new RSASSASigner((RSAPrivateKey) keys.getPrivate()));
        return jwt.serialize();
    }

    private static Jwt decode(String token) throws IOException {
        Path publicKey = directory.resolve("public-key.pem");
        Files.writeString(publicKey, "-----BEGIN PUBLIC KEY-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(keys.getPublic().getEncoded())
                + "\n-----END PUBLIC KEY-----\n");
        // The shared file's audience, with a key standing in for the realm's published keys
        String audience = ServiceConfiguration.load(Map.of("SPRING_CONFIG_IMPORT", "classpath:osaan-defaults.yaml"))
                .getProperty(AUDIENCES + "[0]");
        assertThat(audience).as("the audience the shared settings require").isNotNull();
        JwtDecoder[] decoder = new JwtDecoder[1];
        new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(OAuth2ResourceServerAutoConfiguration.class))
                .withPropertyValues(
                        AUDIENCES + "[0]=" + audience,
                        "spring.security.oauth2.resourceserver.jwt.public-key-location=file:" + publicKey,
                        "spring.security.oauth2.resourceserver.jwt.jws-algorithms=RS256")
                .run(context -> decoder[0] = context.getBean(JwtDecoder.class));
        return decoder[0].decode(token);
    }
}
