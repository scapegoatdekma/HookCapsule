import { PrismaClient } from "@prisma/client";
import { Worker } from "bullmq";
import Redis from "ioredis";
import { config, assertSafeConfig } from "./config";
import { safeRequest } from "./ssrf";
import { redactPreview } from "./security";

assertSafeConfig();
const prisma = new PrismaClient();
const connection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
const publisher = new Redis(config.redisUrl, { maxRetriesPerRequest: null });

async function publish(inboxId: string, runId: string) {
  const run = await prisma.replayRun.findUnique({ where: { id: runId }, include: { attempts: { orderBy: { position: "asc" } } } });
  await publisher.publish("hookcapsule:live", JSON.stringify({ type: "replay.progress", inboxId, run }));
}

const replayWorker = new Worker("hookcapsule-replay", async (job) => {
  const run = await prisma.replayRun.findUnique({ where: { id: job.data.runId }, include: { attempts: { orderBy: { position: "asc" } }, capsule: { include: { events: true } }, inbox: { include: { redactionRules: true } } } });
  if (!run) return;
  await prisma.replayRun.update({ where: { id: run.id }, data: { status: "RUNNING", startedAt: new Date() } });
  await publish(run.inboxId, run.id);
  const events = new Map(run.capsule.events.map((event) => [event.id, event]));
  let failed = 0;
  for (const attempt of run.attempts) {
    const event = events.get(attempt.capsuleEventId);
    if (!event) continue;
    if (run.timing === "original" && event.relativeDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, event.relativeDelayMs));
    await prisma.replayAttempt.update({ where: { id: attempt.id }, data: { status: "RUNNING" } });
    const started = performance.now();
    try {
      const target = new URL(run.targetUrl);
      for (const [key, value] of Object.entries(event.query as Record<string, unknown>)) target.searchParams.set(key, String(value));
      const result = await safeRequest(target.toString(), event.method, event.headers as Record<string, unknown>, event.body);
      const success = result.statusCode >= 200 && result.statusCode < 400;
      if (!success) failed++;
      const safePreview = redactPreview(result.preview, run.inboxId, run.inbox.redactionRules.map((rule) => rule.key));
      await prisma.replayAttempt.update({ where: { id: attempt.id }, data: { status: success ? "SUCCEEDED" : "FAILED", statusCode: result.statusCode, durationMs: Math.round(performance.now() - started), responsePreview: safePreview } });
    } catch (error) {
      failed++;
      const code = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "REQUEST_FAILED";
      await prisma.replayAttempt.update({ where: { id: attempt.id }, data: { status: "FAILED", durationMs: Math.round(performance.now() - started), errorCode: code } });
    }
    await publish(run.inboxId, run.id);
  }
  const status = failed === 0 ? "SUCCEEDED" : failed === run.attempts.length ? "FAILED" : "PARTIAL";
  await prisma.replayRun.update({ where: { id: run.id }, data: { status, finishedAt: new Date() } });
  await publish(run.inboxId, run.id);
}, { connection, concurrency: 4 });

const maintenanceWorker = new Worker("hookcapsule-maintenance", async () => {
  await prisma.inbox.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}, { connection });

async function shutdown() {
  await Promise.all([replayWorker.close(), maintenanceWorker.close()]);
  await Promise.all([connection.quit(), publisher.quit(), prisma.$disconnect()]);
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
console.log("hookcapsule_worker_ready");
