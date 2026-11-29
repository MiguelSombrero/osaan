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
# Sized for a small container, as the services run in k3d (0.5 CPU, 400Mi):
#   UseSerialGC               the collector for one CPU and a small heap
#   MaxRAMPercentage=30       heap of at most 30% of the container's limit
#   MaxMetaspaceSize=192m     caps class metadata, which is otherwise unlimited
#   ReservedCodeCacheSize=48m caps compiled code
#   TieredStopAtLevel=1       C1 compiler only: faster startup and a smaller
#                             code cache, at the cost of peak throughput
#   Xss1m                     the x64 default; arm64's is twice that
ENTRYPOINT ["java", \
  "-XX:+UseSerialGC", \
  "-XX:MaxRAMPercentage=30", \
  "-XX:MaxMetaspaceSize=192m", \
  "-XX:ReservedCodeCacheSize=48m", \
  "-XX:TieredStopAtLevel=1", \
  "-Xss1m", \
  "-jar", "application.jar"]
