package com.github.miguelsombrero.osaan.competence_profile_service;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Stands in for the employee and skill catalog services: answers each stubbed path with a fixed
 * response and records what the client sent. A stub may include the raw query to distinguish
 * requests to the same path. Anything else gets 404.
 */
public class StubHttpServer {

    public record Request(String method, String rawPath, String rawQuery, String authorization, String body) {
    }

    private record Response(int status, String json) {
    }

    private final Map<String, Response> responses = new ConcurrentHashMap<>();
    private final List<Request> requests = new CopyOnWriteArrayList<>();
    private final HttpServer server;

    public StubHttpServer() {
        try {
            server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        server.createContext("/", this::handle);
        server.start();
    }

    public String url() {
        return "http://localhost:" + server.getAddress().getPort();
    }

    public void stub(String method, String path, int status, String json) {
        responses.put(method + " " + path, new Response(status, json));
    }

    public List<Request> requests() {
        return requests;
    }

    public void reset() {
        responses.clear();
        requests.clear();
    }

    private void handle(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod();
        requests.add(new Request(
                method,
                exchange.getRequestURI().getRawPath(),
                exchange.getRequestURI().getRawQuery(),
                exchange.getRequestHeaders().getFirst("Authorization"),
                new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));

        String path = method + " " + exchange.getRequestURI().getPath();
        String query = exchange.getRequestURI().getRawQuery();
        Response response = responses.get(path + "?" + query);
        if (response == null) {
            response = responses.getOrDefault(path, new Response(404, "{}"));
        }
        byte[] body = response.json().getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(response.status(), body.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(body);
        }
    }
}
