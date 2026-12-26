package com.github.miguelsombrero.osaan.competence_matching_service.infrastructure.client;

import com.github.miguelsombrero.osaan.competence_matching_service.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.stream.binder.test.EnableTestBinder;
import org.springframework.context.annotation.Import;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.net.ServerSocket;
import java.net.SocketTimeoutException;
import java.util.ArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@EnableTestBinder
@Import(TestcontainersConfiguration.class)
class SilentCatalogIT {

    @Test
    void parallelCalls_silentCatalog_allTimeOutWithinNineSeconds(@Autowired RestClient.Builder builder) throws Exception {
        try (var workers = Executors.newVirtualThreadPerTaskExecutor(); var catalog = new ServerSocket(0)) {
            RestClient client = builder.baseUrl("http://127.0.0.1:" + catalog.getLocalPort()).build();
            var calls = new ArrayList<Future<?>>();
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(9);
            for (int i = 0; i < 25; i++) {
                calls.add(workers.submit(() -> {
                    assertThatThrownBy(() -> client.get().uri("/v1/skills").retrieve().toBodilessEntity())
                            .isInstanceOf(ResourceAccessException.class)
                            .hasRootCauseInstanceOf(SocketTimeoutException.class);
                }));
            }

            for (var call : calls) {
                call.get(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
            }
        }
    }
}
