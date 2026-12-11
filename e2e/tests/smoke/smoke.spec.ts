import { Endpoint, GW_HTTP, GW_HTTPS, respondTests } from "../support/gateway";

const endpoints: Endpoint[] = [
  { gw: GW_HTTP,  host: "kiali.dev.test",      path: "/", status: 302, redirectsTo: "/kiali/" },
  { gw: GW_HTTP,  host: "grafana.dev.test",     path: "/login" },
  { gw: GW_HTTP,  host: "jaeger.dev.test",      path: "/" },
  { gw: GW_HTTP,  host: "prometheus.dev.test",  path: "/-/healthy" },
  { gw: GW_HTTP,  host: "rabbit.dev.test",      path: "/" },
  { gw: GW_HTTP,  host: "mail.dev.test",        path: "/" },
  { gw: GW_HTTPS, host: "keycloak.dev.test",    path: "/realms/master/.well-known/openid-configuration" },
  { gw: GW_HTTPS, host: "argocd.dev.test",      path: "/" },
  { gw: GW_HTTPS, host: "osaan.dev.test",       path: "/" },
  { gw: GW_HTTPS, host: "admin.dev.test", path: "/" },
];

respondTests(endpoints);
