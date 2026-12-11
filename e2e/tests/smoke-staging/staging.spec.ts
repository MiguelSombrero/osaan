import { Endpoint, GW_HTTP, GW_HTTPS, respondTests } from "../support/gateway";

// Staging's hosts on the gateway. Keycloak is shared with dev: staging has its
// own realm there, and no host of its own.
const endpoints: Endpoint[] = [
  { gw: GW_HTTPS, host: "osaan.staging.test", path: "/" },
  { gw: GW_HTTPS, host: "admin.staging.test", path: "/" },
  { gw: GW_HTTP,  host: "mail.staging.test",  path: "/" },
  { gw: GW_HTTPS, host: "keycloak.dev.test",  path: "/realms/osaan-staging/.well-known/openid-configuration" },
];

respondTests(endpoints);
