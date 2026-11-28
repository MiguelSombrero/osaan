# One image definition for all four services. The jar is built outside Docker;
# the build context is the service's directory:
#   docker build -f microservices/Dockerfile microservices/employee-service

# Extraction is the same for every architecture, so it runs on the builder's.
FROM --platform=$BUILDPLATFORM eclipse-temurin:25-jre-alpine-3.24 AS extract
WORKDIR /builder
COPY target/*.jar application.jar
RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted

# No RUN here: CI builds arm64 without an emulator.
FROM eclipse-temurin:25-jre-alpine-3.24
WORKDIR /application
# Least to most often changed. Module dependencies (osaan-core) are in the
# application layer.
COPY --from=extract /builder/extracted/dependencies/ ./
COPY --from=extract /builder/extracted/spring-boot-loader/ ./
COPY --from=extract /builder/extracted/snapshot-dependencies/ ./
COPY --from=extract /builder/extracted/application/ ./
# Numeric, so that Kubernetes can check runAsNonRoot. The chart runs this user.
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "application.jar"]
