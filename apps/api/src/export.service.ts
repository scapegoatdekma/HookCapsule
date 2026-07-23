import { Injectable } from "@nestjs/common";
import archiver from "archiver";
import type { Response } from "express";
import { fixtureSchema, type CapsuleFixture } from "@hookcapsule/contracts";
import { CapsulesService } from "./capsules.service";
import { PrismaService } from "./prisma.service";

@Injectable()
export class ExportService {
  constructor(private capsules: CapsulesService, private prisma: PrismaService) {}
  async send(capsuleId: string, token: string, response: Response) {
    const capsule = await this.capsules.get(capsuleId, token);
    const latestRun = await this.prisma.replayRun.findFirst({ where: { capsuleId, finishedAt: { not: null } }, orderBy: { finishedAt: "desc" }, include: { attempts: true } });
    const expectedStatuses = new Map(latestRun?.attempts.filter((attempt) => attempt.statusCode !== null).map((attempt) => [attempt.capsuleEventId, attempt.statusCode!]) ?? []);
    const fixture: CapsuleFixture = fixtureSchema.parse({
      schemaVersion: 1,
      capsule: { name: capsule.name, note: capsule.note, createdAt: capsule.createdAt.toISOString() },
      events: capsule.events.filter((event) => event.enabled).map((event) => ({ id: event.id, method: event.method, relativeDelayMs: event.relativeDelayMs, ...(expectedStatuses.has(event.id) ? { expectedStatus: expectedStatuses.get(event.id) } : {}), headers: event.headers, query: event.query, body: event.body })),
    });
    response.attachment("hookcapsule.zip"); response.type("application/zip");
    const zip = archiver("zip", { zlib: { level: 9 } });
    zip.on("error", (error) => response.destroy(error)); zip.pipe(response);
    zip.append(JSON.stringify({ id: capsule.id, name: capsule.name, note: capsule.note, createdAt: capsule.createdAt, events: capsule.events }, null, 2), { name: "capsule.json" });
    zip.append(JSON.stringify(fixture, null, 2), { name: "fixture.json" });
    zip.append(this.testTemplate(), { name: "hookcapsule.test.ts" });
    zip.append(`# ${capsule.name}\n\n${capsule.note || "No incident note supplied."}\n\n## Sequence\n\n${fixture.events.map((e, i) => `${i + 1}. \`${e.method}\` — delay ${e.relativeDelayMs} ms`).join("\n")}\n`, { name: "INCIDENT.md" });
    zip.append(JSON.stringify({ private: true, type: "module", scripts: { test: "vitest run" }, devDependencies: { vitest: "^3.2.4", typescript: "^5.9.2", "@types/node": "^22.18.6" } }, null, 2), { name: "package.json" });
    zip.append("# Run this Capsule\n\n```bash\nnpm install\nTARGET_URL=http://localhost:3000/webhook npm test\n```\n\nSet `REPLAY_TIMING=original` to reproduce captured delays. Edit the assertion block in `hookcapsule.test.ts` for domain-specific checks.\n", { name: "README.md" });
    await zip.finalize();
  }
  private testTemplate() { return `import { readFile } from "node:fs/promises";\nimport { describe, expect, it } from "vitest";\n\nconst fixture = JSON.parse(await readFile(new URL("./fixture.json", import.meta.url), "utf8"));\nconst targetUrl = process.env.TARGET_URL;\nconst useOriginalTiming = process.env.REPLAY_TIMING === "original";\nif (!targetUrl) throw new Error("TARGET_URL is required");\nconst wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));\n\ndescribe(fixture.capsule.name, () => {\n  it("replays the captured sequence", async () => {\n    for (const event of fixture.events) {\n      if (useOriginalTiming && event.relativeDelayMs > 0) await wait(event.relativeDelayMs);\n      const url = new URL(targetUrl);\n      Object.entries(event.query).forEach(([key, value]) => url.searchParams.set(key, String(value)));\n      const response = await fetch(url, { method: event.method, headers: { "content-type": "application/json" }, body: JSON.stringify(event.body) });\n      if (event.expectedStatus) expect(response.status, \`event \${event.id} status\`).toBe(event.expectedStatus);\n      else expect(response.ok, \`event \${event.id} failed\`).toBe(true);\n      const responseBody = await response.text();\n      // Add incident-specific assertions here, for example:\n      // expect(responseBody).toContain("expected-state");\n    }\n  });\n});\n`; }
}
