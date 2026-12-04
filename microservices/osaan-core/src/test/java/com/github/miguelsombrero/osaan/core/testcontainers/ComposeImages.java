package com.github.miguelsombrero.osaan.core.testcontainers;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The images {@code docker-compose.yaml} runs, so Testcontainers start what Compose and k3d
 * run and follow their upgrades.
 */
public final class ComposeImages {

    private ComposeImages() {
    }

    /** The image of {@code repository} in {@code docker-compose.yaml}, such as {@code rabbitmq:4.4.1-management}. */
    public static String of(String repository) {
        String compose = read(findCompose());
        Matcher image = Pattern.compile("^\\s+image:\\s*(" + Pattern.quote(repository) + ":\\S+)", Pattern.MULTILINE)
                .matcher(compose);
        if (!image.find()) {
            throw new IllegalStateException("docker-compose.yaml runs no " + repository + " image");
        }
        return image.group(1);
    }

    // A module runs its tests in its own directory; the file is at the repository root
    private static Path findCompose() {
        for (Path dir = Path.of("").toAbsolutePath(); dir != null; dir = dir.getParent()) {
            Path compose = dir.resolve("docker-compose.yaml");
            if (Files.isRegularFile(compose)) {
                return compose;
            }
        }
        throw new IllegalStateException("No docker-compose.yaml above " + Path.of("").toAbsolutePath());
    }

    private static String read(Path file) {
        try {
            return Files.readString(file);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
