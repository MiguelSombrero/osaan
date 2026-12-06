import { request as httpsRequest } from "node:https";
import { test, expect } from "@playwright/test";

// In-cluster defaults — the Istio ingressgateway service DNS name.
// For local dev, override via env vars:
//   SMOKE_GW_HTTP=http://localhost:9080
//   SMOKE_GW_HTTPS=https://localhost
const GW_HTTP =
  process.env.SMOKE_GW_HTTP ??
  "http://istio-ingressgateway.istio-system.svc.cluster.local";
const GW_HTTPS =
  process.env.SMOKE_GW_HTTPS ??
  "https://istio-ingressgateway.istio-system.svc.cluster.local";

// What each endpoint answers when its route is in place: 200, or the redirect
// its application gives. Istio answers 404 when no HTTPRoute matches the host,
// and 503 when the route's backend is down, so neither passes.
type Endpoint = { gw: string; host: string; path: string; status?: number; redirectsTo?: string };

const endpoints: Endpoint[] = [
  { gw: GW_HTTP,  host: "kiali.local",      path: "/", status: 302, redirectsTo: "/kiali/" },
  { gw: GW_HTTP,  host: "grafana.local",     path: "/login" },
  { gw: GW_HTTP,  host: "jaeger.local",      path: "/" },
  { gw: GW_HTTP,  host: "prometheus.local",  path: "/-/healthy" },
  { gw: GW_HTTP,  host: "rabbit.local",      path: "/" },
  { gw: GW_HTTP,  host: "mail.local",        path: "/" },
  { gw: GW_HTTPS, host: "keycloak.local",    path: "/realms/master/.well-known/openid-configuration" },
  { gw: GW_HTTPS, host: "argocd.local",      path: "/" },
  { gw: GW_HTTPS, host: "osaan.local",       path: "/" },
  { gw: GW_HTTPS, host: "osaan.admin.local", path: "/" },
];

type Answer = { status: number; location?: string };

// The Istio gateway picks a TLS server by SNI, so an HTTPS request must
// present the virtual host as its server name, not the gateway's address.
// Playwright's request context cannot set SNI apart from the URL.
function httpsAnswer(gw: string, host: string, path: string): Promise<Answer> {
  const url = new URL(gw);
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path,
        method: "GET",
        servername: host,
        headers: { Host: host },
        rejectUnauthorized: false,
        timeout: 15_000,
      },
      (res) => {
        res.resume();
        resolve({ status: res.statusCode ?? 0, location: res.headers.location });
      }
    );
    req.on("timeout", () => req.destroy(new Error(`${host}${path} timed out`)));
    req.on("error", reject);
    req.end();
  });
}

for (const { gw, host, path, status = 200, redirectsTo } of endpoints) {
  test(`${host} responds`, async ({ request }) => {
    let answer: Answer;
    if (gw.startsWith("https:")) {
      answer = await httpsAnswer(gw, host, path);
    } else {
      const response = await request.get(`${gw}${path}`, {
        headers: { Host: host },
        failOnStatusCode: false,
        maxRedirects: 0,
      });
      answer = { status: response.status(), location: response.headers()["location"] };
    }
    expect(answer.status, `${host}${path} returned ${answer.status}`).toBe(status);
    if (redirectsTo) {
      // The redirect names the host the request carried, so only its path is compared.
      expect(new URL(answer.location ?? "", `http://${host}`).pathname).toBe(redirectsTo);
    }
  });
}
