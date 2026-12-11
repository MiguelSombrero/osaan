import { request as httpsRequest } from "node:https";
import { test, expect } from "@playwright/test";

// From the Mac: SMOKE_GW_HTTP=http://localhost:9080 SMOKE_GW_HTTPS=https://localhost
export const GW_HTTP =
  process.env.SMOKE_GW_HTTP ??
  "http://istio-ingressgateway.istio-system.svc.cluster.local";
export const GW_HTTPS =
  process.env.SMOKE_GW_HTTPS ??
  "https://istio-ingressgateway.istio-system.svc.cluster.local";

// What each endpoint answers when its route is in place: 200, or the redirect
// its application gives. Istio answers 404 when no HTTPRoute matches the host,
// and 503 when the route's backend is down, so neither passes.
export type Endpoint = { gw: string; host: string; path: string; status?: number; redirectsTo?: string };

type Answer = { status: number; location?: string };

// The gateway picks a TLS server by SNI, which Playwright's request context cannot set apart from
// the URL. The certificate is checked against the cluster CA: in the cluster the Testkube
// workflows mount it, from the host NODE_EXTRA_CA_CERTS names it (e2e/README.md).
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

export function respondTests(endpoints: Endpoint[]) {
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
}
