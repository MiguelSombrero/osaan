package com.github.miguelsombrero.osaan.core.config;

import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.EnumerablePropertySource;
import org.springframework.core.env.Environment;
import org.springframework.core.env.PropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.DefaultResourceLoader;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Loads the configuration of the service on the test classpath the way Spring Boot does when it
 * starts, with only the environment variables given, so that nothing set on the host reaches it.
 */
public final class ServiceConfiguration {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Path ENVIRONMENT = Path.of("..", "..", "environments", "osaan-dev");
    private static final String PROFILE_KEY = "spring.config.activate.on-profile";
    private static final String IMPORT_KEY = "spring.config.import";

    private ServiceConfiguration() {
    }

    public static Environment load(Map<String, String> environmentVariables, String... profiles) {
        ConfigurableEnvironment environment = new StandardEnvironment();
        environment.getPropertySources().replace(
                StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                new SystemEnvironmentPropertySource(
                        StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                        new HashMap<>(environmentVariables)));
        ConfigDataEnvironmentPostProcessor.applyTo(environment, new DefaultResourceLoader(), null, profiles);
        ConfigurationPropertySources.attach(environment);
        return environment;
    }

    /** The variables the chart's deployment takes from the database Secret, with test values. */
    public static Map<String, String> databaseSecret() {
        return Map.of(
                "POSTGRESQL_HOST", "database.test",
                "POSTGRES_DB", "test-db",
                "POSTGRES_USER", "test-user",
                "POSTGRES_PASSWORD", "test-password");
    }

    /** The variables the chart's deployment takes from the RabbitMQ Secret, with test values. */
    public static Map<String, String> rabbitMqSecret() {
        return Map.of(
                "SPRING_RABBITMQ_HOST", "broker.test",
                "SPRING_RABBITMQ_PORT", "5673",
                "SPRING_RABBITMQ_USERNAME", "broker-user",
                "SPRING_RABBITMQ_PASSWORD", "broker-password");
    }

    /**
     * What a service's pod gets in k3d: the ConfigMap of the chart's values for the service,
     * and the variables taken from Secrets, which the caller gives.
     */
    @SafeVarargs
    public static Environment loadAsInK3d(String service, Map<String, String>... secrets) {
        Map<String, String> variables = new HashMap<>(chartConfigMap(service));
        for (Map<String, String> secret : secrets) {
            variables.putAll(secret);
        }
        return load(variables);
    }

    /**
     * ConfigMap variables of the service's chart values that no placeholder reads, as a renamed
     * one would be. JAVA_TOOL_OPTIONS is the JVM's own.
     */
    public static List<String> unreadChartVariables(String service) {
        List<Object> values = new ArrayList<>(settings("osaan-defaults.yaml", false).values());
        values.addAll(settings("application.yaml", false).values());
        return chartConfigMap(service).keySet().stream()
                .filter(name -> !name.equals("JAVA_TOOL_OPTIONS"))
                .filter(name -> values.stream().map(Object::toString)
                        .noneMatch(value -> value.contains("${" + name + ":") || value.contains("${" + name + "}")))
                .toList();
    }

    /** The ConfigMap the ApplicationSet gives a service: the Java services' defaults, then its own file. */
    private static Map<String, String> chartConfigMap(String service) {
        Map<String, String> variables = new LinkedHashMap<>();
        for (Path values : List.of(
                ENVIRONMENT.resolve("app-defaults").resolve("java-service.yaml"),
                ENVIRONMENT.resolve("values").resolve(service + ".yaml"))) {
            try (Reader reader = Files.newBufferedReader(values)) {
                Map<String, Object> chart = new Yaml().load(reader);
                Map<?, ?> configMap = (Map<?, ?>) chart.get("configMap");
                if (configMap == null) {
                    continue;
                }
                Map<?, ?> data = (Map<?, ?>) configMap.get("data");
                data.forEach((name, value) -> variables.put(name.toString(), value.toString()));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        return variables;
    }

    /**
     * Settings written down more than once: in a service's file with the value the shared file
     * already gives it, or in the local profile with the value it has without any profile.
     */
    public static List<String> repeatedSettings() {
        Map<String, Object> shared = settings("osaan-defaults.yaml", false);
        Map<String, Object> service = settings("application.yaml", false);
        Map<String, Object> sharedLocal = settings("osaan-defaults.yaml", true);
        Map<String, Object> serviceLocal = settings("application-local.yaml", false);
        // Test values for the Secret, so that the datasource settings resolve.
        Environment withoutProfile = load(databaseSecret());

        List<String> repeated = new ArrayList<>();
        service.forEach((key, value) -> {
            if (shared.containsKey(key) && Objects.equals(shared.get(key).toString(), value.toString())) {
                repeated.add("application.yaml repeats the shared " + key);
            }
        });
        serviceLocal.forEach((key, value) -> {
            if (sharedLocal.containsKey(key) && Objects.equals(sharedLocal.get(key).toString(), value.toString())) {
                repeated.add("application-local.yaml repeats the shared local " + key);
            }
        });
        Map<String, Object> allLocal = new LinkedHashMap<>(sharedLocal);
        allLocal.putAll(serviceLocal);
        allLocal.forEach((key, value) -> {
            if (value.toString().equals(withoutProfile.getProperty(key))) {
                repeated.add("the local profile repeats the default of " + key);
            }
        });
        return repeated;
    }

    /** Local settings whose name application.yaml and the shared file do not declare. */
    public static List<String> undeclaredLocalSettings() {
        Map<String, Object> declared = new LinkedHashMap<>(settings("osaan-defaults.yaml", false));
        declared.putAll(settings("application.yaml", false));
        Map<String, Object> local = new LinkedHashMap<>(settings("osaan-defaults.yaml", true));
        local.putAll(settings("application-local.yaml", false));
        return local.keySet().stream()
                .filter(key -> !declared.containsKey(key))
                .toList();
    }

    /**
     * `management.*` settings that no Spring Boot module on the classpath declares, as a renamed
     * or removed one would be: Spring Boot ignores an unknown property without a word, so traces
     * would stop at the first rename.
     */
    public static List<String> unknownManagementSettings() {
        Set<String> declared = new HashSet<>();
        try {
            for (URL metadata : Collections.list(ServiceConfiguration.class.getClassLoader()
                    .getResources("META-INF/spring-configuration-metadata.json"))) {
                try (Reader reader = new InputStreamReader(metadata.openStream(), StandardCharsets.UTF_8)) {
                    for (JsonNode property : JSON.readTree(reader).get("properties")) {
                        declared.add(property.get("name").asString());
                    }
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        Map<String, Object> written = new LinkedHashMap<>(settings("osaan-defaults.yaml", false));
        written.putAll(settings("osaan-defaults.yaml", true));
        written.putAll(settings("application.yaml", false));
        written.putAll(settings("application-local.yaml", false));
        return written.keySet().stream()
                .filter(key -> key.startsWith("management."))
                .filter(key -> declared.stream().noneMatch(name -> key.equals(name) || key.startsWith(name + ".")))
                .sorted()
                .toList();
    }

    /** The settings of a classpath YAML file's documents for the local profile, or for none. */
    private static Map<String, Object> settings(String resource, boolean forLocalProfile) {
        try {
            Map<String, Object> settings = new LinkedHashMap<>();
            for (PropertySource<?> document :
                    new YamlPropertySourceLoader().load(resource, new ClassPathResource(resource))) {
                if ("local".equals(document.getProperty(PROFILE_KEY)) != forLocalProfile) {
                    continue;
                }
                EnumerablePropertySource<?> values = (EnumerablePropertySource<?>) document;
                for (String key : values.getPropertyNames()) {
                    if (!key.equals(PROFILE_KEY) && !key.equals(IMPORT_KEY)) {
                        settings.put(key, values.getProperty(key));
                    }
                }
            }
            return settings;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
