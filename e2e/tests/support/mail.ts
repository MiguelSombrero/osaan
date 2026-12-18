import { expect, type APIRequestContext, type PlaywrightWorkerArgs } from "@playwright/test";

// Mailpit, through the gateway as in the smoke test. From the Mac: MAIL_GW_HTTP=http://localhost:9080
const mailGateway =
  process.env.MAIL_GW_HTTP ?? "http://istio-ingressgateway.istio-system.svc.cluster.local";

export const managerMail = "mikko.virtanen@example.com";

export type Mail = { ID: string; Subject: string; To: { Address: string }[] };

export function mailClient(playwright: PlaywrightWorkerArgs["playwright"]): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: mailGateway,
    extraHTTPHeaders: { Host: "mail.dev.test" },
  });
}

/* Mailpit keeps 500 messages and drops the oldest, so a count can stay the same while a new
   message arrives. A run therefore keeps the ids it found before it acts, and only a message
   outside them is its own. */
export async function mailsTo(
  mail: APIRequestContext,
  address: string,
  ...terms: string[]
): Promise<Mail[]> {
  const found = await mail.get(
    `/api/v1/search?limit=200&query=${encodeURIComponent(`to:${address} ${terms.join(" ")}`)}`
  );
  expect(found.status(), "search the mail").toBe(200);
  return (await found.json()).messages;
}

export async function newMailsTo(
  mail: APIRequestContext,
  known: Set<string>,
  address: string,
  ...terms: string[]
): Promise<Mail[]> {
  return (await mailsTo(mail, address, ...terms)).filter((message) => !known.has(message.ID));
}

/* Older mail of the same recipient and subject, which a check on the subject alone would take for
   the run's own. Returns its id, for the run to delete when it ends. */
export async function sendHistoricalMail(
  mail: APIRequestContext,
  to: string,
  subject: string,
  text: string
): Promise<string> {
  const sent = await mail.post("/api/v1/send", {
    data: { From: { Email: "historical@example.com" }, To: [{ Email: to }], Subject: subject, Text: text },
  });
  expect(sent.status(), "send the historical mail").toBe(200);
  return (await sent.json()).ID;
}

export async function deleteMail(mail: APIRequestContext, ...ids: string[]) {
  if (ids.length > 0) await mail.delete("/api/v1/messages", { data: { IDs: ids } });
}
