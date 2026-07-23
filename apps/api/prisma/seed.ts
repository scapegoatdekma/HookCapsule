import { PrismaClient } from "@prisma/client";
import { tokenDigest } from "../src/security";

const prisma = new PrismaClient();
async function main() {
  const inbox = await prisma.inbox.upsert({
    where: { ingestTokenDigest: tokenDigest("seed-ingest-token") },
    update: { expiresAt: new Date(Date.now() + 86_400_000) },
    create: { name: "Synthetic payment retry", ingestTokenDigest: tokenDigest("seed-ingest-token"), managementTokenDigest: tokenDigest("seed-management-token"), expiresAt: new Date(Date.now() + 86_400_000), redactionRules: { create: [{ key: "customer_reference" }] } },
  });
  if (await prisma.event.count({ where: { inboxId: inbox.id } })) return;
  await prisma.event.createMany({ data: [
    { inboxId: inbox.id, method: "POST", eventType: "payment.failed", contentType: "application/json", payloadSize: 164, headers: { "x-event-type": "payment.failed", authorization: "[REDACTED_TOKEN_65c7216f]" }, query: {}, body: { type: "payment.failed", customer: { email: "user_65c7216f@example.test", ip: "192.0.2.41" }, attempt: 1 }, receivedAt: new Date(Date.now() - 4500) },
    { inboxId: inbox.id, method: "POST", eventType: "payment.retry", contentType: "application/json", payloadSize: 158, headers: { "x-event-type": "payment.retry" }, query: {}, body: { type: "payment.retry", customer: { email: "user_65c7216f@example.test", ip: "192.0.2.41" }, attempt: 2 }, receivedAt: new Date() },
  ] });
  console.log(`Seed inbox ${inbox.id}; management token: seed-management-token`);
}
main().finally(() => prisma.$disconnect());
