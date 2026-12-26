package com.github.miguelsombrero.osaan.core.exception;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(OutputCaptureExtension.class)
class GlobalControllerExceptionHandlerTest {

    private static final String LEAK =
            "could not execute statement; SQL [insert into skills]; constraint [skills_name_key]";

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new FailingController())
                .setControllerAdvice(new GlobalControllerExceptionHandler())
                .build();
    }

    @Test
    void unexpectedException_returns500WithAFixedTextAndLogsItsMessage(CapturedOutput output) throws Exception {
        mockMvc.perform(get("/fail/internal"))
                .andExpect(status().isInternalServerError())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("An unexpected error occurred"))
                .andExpect(content().string(not(containsString("SQL"))));

        assertThat(output).contains(LEAK);
    }

    @ParameterizedTest
    @CsvSource({"401,401", "403,403", "404,404", "409,409", "400,400", "422,400"})
    void downstreamClientError_keepsTheStatusOfAuthenticationAccessAndConflict_withoutItsMessage(
            int downstream, int expected) throws Exception {
        mockMvc.perform(get("/fail/downstream/{status}", downstream))
                .andExpect(status().is(expected))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(content().string(not(containsString("internal-host"))));
    }

    // A timeout, a refused connection and an open circuit breaker all mean the same to the caller:
    // try again later. The address of the service stays in the log.
    @ParameterizedTest
    @CsvSource({"unreachable", "unavailable", "500", "502", "503"})
    void downstreamNotAnswering_returns503WithAFixedText(String kind) throws Exception {
        mockMvc.perform(get("/fail/down/{kind}", kind))
                .andExpect(status().isServiceUnavailable())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("A service this one depends on is not answering"))
                .andExpect(content().string(not(containsString("internal-host"))));
    }

    @Test
    void illegalArgument_returns400WithoutItsMessage() throws Exception {
        mockMvc.perform(get("/fail/invalid"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(not(containsString("secret"))));
    }

    @ParameterizedTest
    @CsvSource({"integrity", "duplicate", "wrapped"})
    void dataIntegrityViolation_returns409WithoutTheDatabaseMessage(String kind) throws Exception {
        mockMvc.perform(get("/fail/conflict/{kind}", kind))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The request conflicts with existing data"))
                .andExpect(content().string(not(containsString("SQL"))));
    }

    @RestController
    static class FailingController {

        @GetMapping("/fail/internal")
        void internal() {
            throw new IllegalStateException(LEAK);
        }

        @GetMapping("/fail/downstream/{status}")
        void downstream(@PathVariable int status) {
            throw HttpClientErrorException.create(HttpStatus.valueOf(status),
                    "GET http://internal-host/v1/employees failed", new HttpHeaders(),
                    "{\"stack\":\"internal-host\"}".getBytes(StandardCharsets.UTF_8), StandardCharsets.UTF_8);
        }

        @GetMapping("/fail/down/{kind}")
        void down(@PathVariable String kind) {
            if (kind.equals("unreachable")) {
                throw new ResourceAccessException("I/O error on GET request for \"http://internal-host/v1\"",
                        new SocketTimeoutException("Read timed out"));
            }
            if (!kind.equals("unavailable")) {
                throw HttpServerErrorException.create(HttpStatus.valueOf(Integer.parseInt(kind)),
                        "internal-host", new HttpHeaders(), null, null);
            }
            throw new ServiceUnavailableException("The circuit breaker of internal-host is open");
        }

        @GetMapping("/fail/invalid")
        void invalid() {
            throw new IllegalArgumentException("secret internal reason");
        }

        @GetMapping("/fail/conflict/{kind}")
        void conflict(@PathVariable String kind) {
            switch (kind) {
                case "integrity" -> throw new DataIntegrityViolationException(LEAK);
                case "duplicate" -> throw new DuplicateKeyException(LEAK);
                default -> throw new IllegalStateException("save failed", new DataIntegrityViolationException(LEAK));
            }
        }
    }
}
