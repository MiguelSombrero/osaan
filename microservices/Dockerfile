# The jar is built outside Docker; the context is the service's directory:
#   docker build -f microservices/Dockerfile microservices/employee-service

# Architecture-independent, so it runs on the builder's platform.
FROM --platform=$BUILDPLATFORM eclipse-temurin:25-jre-alpine-3.24 AS extract
WORKDIR /builder
COPY target/*.jar application.jar
RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted

# No RUN here: CI builds arm64 without an emulator.
FROM eclipse-temurin:25-jre-alpine-3.24
WORKDIR /application
COPY --from=extract /builder/extracted/dependencies/ ./
COPY --from=extract /builder/extracted/spring-boot-loader/ ./
COPY --from=extract /builder/extracted/snapshot-dependencies/ ./
COPY --from=extract /builder/extracted/application/ ./
# Numeric for runAsNonRoot; environments/osaan-dev/app-defaults/java-service.yaml matches it.
USER 10001:10001
EXPOSE 8080
# Sized for 0.5 CPU and 400Mi. C1 only trades peak throughput for startup and
# a smaller code cache; Xss1m halves arm64's default to x64's.
ENTRYPOINT ["java", \
  "-XX:+UseSerialGC", \
  "-XX:MaxRAMPercentage=30", \
  "-XX:MaxMetaspaceSize=192m", \
  "-XX:ReservedCodeCacheSize=48m", \
  "-XX:TieredStopAtLevel=1", \
  "-Xss1m", \
  "-jar", "application.jar"]
