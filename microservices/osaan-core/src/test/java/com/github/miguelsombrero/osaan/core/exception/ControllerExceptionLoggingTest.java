package com.github.miguelsombrero.osaan.core.exception;

import com.github.miguelsombrero.osaan.core.config.ServiceSecurityConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.context.TypeExcludeFilter;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.WebApplicationContext;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// The whole of osaan-core is scanned and auto-configured, as in a service, so that anything else
// here that logs a controller's failure shows up as a second line.
@ExtendWith(OutputCaptureExtension.class)
// springdoc is off: it does not start with the swagger-core this module's tests run on.
@SpringBootTest(classes = ControllerExceptionLoggingTest.Service.class, properties = {
        "app.auth.disabled=true", "springdoc.api-docs.enabled=false", "springdoc.swagger-ui.enabled=false"})
class ControllerExceptionLoggingTest {

    @Autowired
    private WebApplicationContext context;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    // The service's own 404, and two errors the framework raises before the controller runs
    @ParameterizedTest
    @CsvSource({
            "GET, /logging/missing, 404",
            "GET, /logging/typed/rejected-value, 400",
            "DELETE, /logging/missing, 405"})
    void clientError_writesOneWarningWithoutStackTraceOrArguments(
            String method, String path, int expected, CapturedOutput output) throws Exception {
        List<String> logged = loggedBy(method, path, expected, output);

        assertThat(logged).singleElement().asString()
                .contains(" WARN ")
                .doesNotContain("rejected-value");
    }

    @Test
    void serverError_writesOneErrorWithItsStackTrace(CapturedOutput output) throws Exception {
        List<String> logged = loggedBy("GET", "/logging/broken", 500, output);

        assertThat(logged).filteredOn(line -> line.contains(" ERROR ") || line.contains(" WARN ")).hasSize(1);
        assertThat(logged).anyMatch(line -> line.startsWith("\tat " + FailingController.class.getName()));
    }

    private List<String> loggedBy(String method, String path, int expected, CapturedOutput output) throws Exception {
        int before = output.getOut().length();
        mockMvc.perform(request(HttpMethod.valueOf(method), path)).andExpect(status().is(expected));
        return output.getOut().substring(before).lines().toList();
    }

    // @SpringBootApplication without @Configuration: the services' MVC slices scan this package of
    // the test jar, and must not find an application in it.
    @EnableAutoConfiguration
    @ComponentScan(basePackages = "com.github.miguelsombrero.osaan.core",
            excludeFilters = @ComponentScan.Filter(type = FilterType.CUSTOM, classes = TypeExcludeFilter.class))
    @Import(FailingController.class)
    static class Service {

        @Bean
        ServiceSecurityConfiguration.AccessRules accessRules() {
            return new ServiceSecurityConfiguration.AccessRules(false, routes -> {
            });
        }
    }

    @RestController
    static class FailingController {

        @GetMapping("/logging/missing")
        void missing() {
            throw new ResourceNotFoundException("Nothing here");
        }

        @GetMapping("/logging/typed/{id}")
        void typed(@PathVariable UUID id) {
        }

        @GetMapping("/logging/broken")
        void broken() {
            throw new IllegalStateException("broken");
        }
    }
}
