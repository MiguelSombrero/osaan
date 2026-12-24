import { expect, type APIRequestContext } from "@playwright/test";

// Only `make preview` can add a skill as a user: no UI route does that yet, and the cluster exposes
// neither skill-catalog-service nor a client that hands a test a token.
export const canSuggestSkills = process.env.E2E_PREVIEW === "true";
export const suggestingNeedsPreview = "adding a skill as a user needs make preview";

const keycloak = "http://localhost:8080/realms/osaan/protocol/openid-connect";
// The local realm's Swagger UI client (keycloak/realms/osaan-realm.json)
const client = { id: "osaan-swagger", secret: "osaan-swagger-secret" };
const redirect = "http://localhost:8092/swagger-ui/oauth2-redirect.html";

/** Adds a skill through the users' endpoint as `liisa`, who is no admin, so that it waits. */
export async function suggestSkill(request: APIRequestContext, name: string) {
  const form = await request.get(`${keycloak}/auth`, {
    params: { client_id: client.id, redirect_uri: redirect, response_type: "code", scope: "openid" },
  });
  const action = (await form.text()).match(/<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/)?.[1];
  // A session left from an earlier call skips the form and answers the redirect at once
  const callback = action
    ? (
        await request.post(action.replaceAll("&amp;", "&"), {
          form: { username: "liisa", password: "liisa" },
          maxRedirects: 0,
        })
      ).headers()["location"]
    : form.url();
  const token = await request.post(`${keycloak}/token`, {
    form: {
      grant_type: "authorization_code",
      client_id: client.id,
      client_secret: client.secret,
      redirect_uri: redirect,
      code: new URL(callback).searchParams.get("code")!,
    },
  });
  expect(token.status(), "a token for liisa").toBe(200);
  const added = await request.post("http://localhost:8092/v1/skills", {
    headers: { Authorization: `Bearer ${(await token.json()).access_token}` },
    data: { name },
  });
  expect(added.status(), `liisa adds ${name}`).toBe(201);
}
