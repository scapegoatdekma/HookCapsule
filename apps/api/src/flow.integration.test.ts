import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { PrismaClient } from "@prisma/client";

const base = process.env.INTEGRATION_API_URL ?? "http://localhost:4000";

async function json<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${base}${path}`, { ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...init.headers } });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json() as Promise<T>;
}

describe("HookCapsule integration flow", () => {
  it("ingests redacted events, replays them through BullMQ and exports a complete fixture", async () => {
    const inbox = await json<{ id: string; ingestUrl: string; managementToken: string }>("/inboxes", { method: "POST", body: JSON.stringify({ name: "Integration incident", redactionKeys: ["customer_ref"] }) });
    for (const type of ["payment.failed", "payment.retry"]) {
      const response = await fetch(inbox.ingestUrl, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer prod-token" }, body: JSON.stringify({ type, paymentId: inbox.id, email: "integration-person@example.com", accessToken: "response-secret-token", customer_ref: "CUST-SECRET-42" }) });
      expect(response.status).toBe(201);
    }
    const feed = await json<{ items: Array<{ id: string; body: Record<string, unknown>; headers: Record<string, unknown> }> }>(`/inboxes/${inbox.id}/events`, {}, inbox.managementToken);
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0].body.email).toBe(feed.items[1].body.email);
    expect(JSON.stringify(feed)).not.toContain("integration-person@example.com");
    expect(JSON.stringify(feed)).not.toContain("CUST-SECRET-42");
    expect(JSON.stringify(feed)).not.toContain("prod-token");

    const capsule = await json<{ id: string }>(`/inboxes/${inbox.id}/capsules`, { method: "POST", body: JSON.stringify({ name: "Order retry", note: "Synthetic integration fixture", eventIds: feed.items.map((event) => event.id).reverse() }) }, inbox.managementToken);
    const run = await json<{ id: string }>(`/capsules/${capsule.id}/replays`, { method: "POST", body: JSON.stringify({ targetUrl: "http://demo:5050/webhook", timing: "none" }) }, inbox.managementToken);
    let status = "QUEUED";
    for (let attempt = 0; attempt < 40 && !["SUCCEEDED", "FAILED", "PARTIAL"].includes(status); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      status = (await json<{ status: string }>(`/replays/${run.id}`, {}, inbox.managementToken)).status;
    }
    expect(status).toBe("SUCCEEDED");
    const finishedRun = await json<{ attempts: Array<{ responsePreview?: string }> }>(`/replays/${run.id}`, {}, inbox.managementToken);
    expect(JSON.stringify(finishedRun.attempts)).not.toContain("integration-person@example.com");
    expect(JSON.stringify(finishedRun.attempts)).not.toContain("response-secret-token");
    expect(JSON.stringify(finishedRun.attempts)).not.toContain("upstream-operator@example.com");
    expect(JSON.stringify(finishedRun.attempts)).not.toContain("upstream-production-token");

    const prisma = new PrismaClient({ datasources: { db: { url: process.env.INTEGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? "postgresql://hookcapsule:hookcapsule@localhost:5432/hookcapsule" } } });
    const persistedEvents = await prisma.event.findMany({ where: { inboxId: inbox.id } });
    const persistedAttempts = await prisma.replayAttempt.findMany({ where: { replayRun: { inboxId: inbox.id } } });
    await prisma.$disconnect();
    const persisted = JSON.stringify([persistedEvents, persistedAttempts]);
    expect(persisted).not.toContain("integration-person@example.com");
    expect(persisted).not.toContain("response-secret-token");
    expect(persisted).not.toContain("upstream-operator@example.com");
    expect(persisted).not.toContain("upstream-production-token");
    expect(persisted).not.toContain("CUST-SECRET-42");

    const exported = await fetch(`${base}/capsules/${capsule.id}/export`, { headers: { authorization: `Bearer ${inbox.managementToken}` } });
    expect(exported.status).toBe(200);
    const files = unzipSync(new Uint8Array(await exported.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(["INCIDENT.md", "README.md", "capsule.json", "fixture.json", "hookcapsule.test.ts", "package.json"].sort());
    const fixture = JSON.parse(strFromU8(files["fixture.json"]));
    expect(fixture.schemaVersion).toBe(1);
    expect(fixture.events.map((event: { expectedStatus: number }) => event.expectedStatus)).toEqual([202, 204]);
    expect(strFromU8(files["hookcapsule.test.ts"])).toContain("REPLAY_TIMING");
    expect(JSON.parse(strFromU8(files["package.json"])).scripts.test).toBe("vitest run");

    const savedCapsule = await json<{ events: Array<{ id: string; enabled: boolean; relativeDelayMs: number }> }>(`/capsules/${capsule.id}`, {}, inbox.managementToken);
    const reversed = [...savedCapsule.events].reverse().map((event, position) => ({ ...event, position }));
    await json(`/capsules/${capsule.id}`, { method: "PATCH", body: JSON.stringify({ events: reversed }) }, inbox.managementToken);
    const brokenRun = await json<{ id: string }>(`/capsules/${capsule.id}/replays`, { method: "POST", body: JSON.stringify({ targetUrl: "http://demo:5050/webhook", timing: "none" }) }, inbox.managementToken);
    let brokenStatus = "QUEUED";
    let brokenAttempts: Array<{ statusCode?: number }> = [];
    for (let attempt = 0; attempt < 40 && !["SUCCEEDED", "FAILED", "PARTIAL"].includes(brokenStatus); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const current = await json<{ status: string; attempts: Array<{ statusCode?: number }> }>(`/replays/${brokenRun.id}`, {}, inbox.managementToken);
      brokenStatus = current.status; brokenAttempts = current.attempts;
    }
    expect(brokenStatus).toBe("PARTIAL");
    expect(brokenAttempts.map((attempt) => attempt.statusCode)).toEqual([409, 202]);
  });
});
