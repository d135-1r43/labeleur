# Keycloak for Labeleur: the email allowlist provider, the login theme and
# the realm, which is imported on first start.

FROM maven:3.10.0-eclipse-temurin-27 AS extension
WORKDIR /build
COPY extension/pom.xml .
RUN mvn -q -B dependency:go-offline
COPY extension/src src
RUN mvn -q -B package

FROM quay.io/keycloak/keycloak:26.8.2-4 AS builder
COPY --from=extension /build/target/labeleur-keycloak.jar /opt/keycloak/providers/
COPY themes/labeleur /opt/keycloak/themes/labeleur
ENV KC_DB=postgres KC_HEALTH_ENABLED=true
RUN /opt/keycloak/bin/kc.sh build

FROM quay.io/keycloak/keycloak:26.8.2-4
COPY --from=builder /opt/keycloak/ /opt/keycloak/
COPY realm/labeleur-realm.json /opt/keycloak/data/import/
ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]
CMD ["start", "--optimized", "--import-realm"]
