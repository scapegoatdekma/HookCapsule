import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CreateCapsuleInput, StartReplayInput, UpdateCapsuleInput } from "@hookcapsule/contracts";
import { PrismaService } from "./prisma.service";
import { InboxesService } from "./inboxes.service";
import { QueueService } from "./queue.service";
import { ApiException } from "./http";
import { validateTargetUrl } from "./ssrf";

const capsuleInclude = { events: { orderBy: { position: "asc" as const } } };

@Injectable()
export class CapsulesService {
  constructor(private prisma: PrismaService, private inboxes: InboxesService, private queue: QueueService) {}

  async create(inboxId: string, token: string, input: CreateCapsuleInput) {
    await this.inboxes.managedInbox(inboxId, token);
    const events = await this.prisma.event.findMany({ where: { inboxId, id: { in: input.eventIds } } });
    const byId = new Map(events.map((event) => [event.id, event]));
    if (byId.size !== input.eventIds.length) throw new ApiException(400, "EVENT_SELECTION_INVALID", "One or more events do not belong to this inbox");
    const selected = input.eventIds.map((id) => byId.get(id)!);
    return this.prisma.capsule.create({ data: {
      inboxId, name: input.name, note: input.note,
      events: { create: selected.map((event, position) => ({
        sourceEventId: event.id, position, enabled: true,
        relativeDelayMs: position === 0 ? 0 : Math.max(0, event.receivedAt.getTime() - selected[position - 1].receivedAt.getTime()),
        method: event.method, headers: event.headers as Prisma.InputJsonValue, query: event.query as Prisma.InputJsonValue, body: event.body as Prisma.InputJsonValue,
      })) },
    }, include: capsuleInclude });
  }

  async get(id: string, token: string) {
    const capsule = await this.prisma.capsule.findUnique({ where: { id }, include: capsuleInclude });
    if (!capsule) throw new ApiException(404, "CAPSULE_NOT_FOUND", "Capsule was not found");
    await this.inboxes.managedInbox(capsule.inboxId, token);
    return capsule;
  }

  async update(id: string, token: string, input: UpdateCapsuleInput) {
    const current = await this.get(id, token);
    if (input.events) {
      const known = new Set(current.events.map((event) => event.id));
      if (input.events.some((event) => !known.has(event.id)) || new Set(input.events.map((e) => e.position)).size !== input.events.length) {
        throw new ApiException(400, "CAPSULE_SEQUENCE_INVALID", "Capsule event sequence is invalid");
      }
      await this.prisma.$transaction(input.events.map((event) => this.prisma.capsuleEvent.update({ where: { id: event.id }, data: { position: event.position + 10_000 } })));
      await this.prisma.$transaction(input.events.map((event) => this.prisma.capsuleEvent.update({ where: { id: event.id }, data: { position: event.position, enabled: event.enabled, relativeDelayMs: event.relativeDelayMs } })));
    }
    return this.prisma.capsule.update({ where: { id }, data: { ...(input.name ? { name: input.name } : {}), ...(input.note !== undefined ? { note: input.note } : {}) }, include: capsuleInclude });
  }

  async replay(id: string, token: string, input: StartReplayInput, onlyEventIds?: string[]) {
    const capsule = await this.get(id, token);
    await validateTargetUrl(input.targetUrl);
    const events = capsule.events.filter((event) => event.enabled && (!onlyEventIds || onlyEventIds.includes(event.id)));
    if (!events.length) throw new ApiException(400, "NO_REPLAY_EVENTS", "No enabled events are available for replay");
    const run = await this.prisma.replayRun.create({ data: {
      inboxId: capsule.inboxId, capsuleId: id, targetUrl: input.targetUrl, timing: input.timing,
      attempts: { create: events.map((event) => ({ capsuleEventId: event.id, position: event.position })) },
    }, include: { attempts: { orderBy: { position: "asc" } } } });
    await this.queue.replay.add("replay", { runId: run.id }, { removeOnComplete: 100, removeOnFail: 100 });
    return run;
  }

  async getRun(id: string, token: string) {
    const run = await this.prisma.replayRun.findUnique({ where: { id }, include: { attempts: { orderBy: { position: "asc" } }, capsule: true } });
    if (!run) throw new ApiException(404, "REPLAY_NOT_FOUND", "Replay run was not found");
    await this.inboxes.managedInbox(run.inboxId, token);
    return run;
  }

  async retryFailed(id: string, token: string) {
    const run = await this.getRun(id, token);
    const failed = run.attempts.filter((attempt) => attempt.status === "FAILED").map((attempt) => attempt.capsuleEventId);
    return this.replay(run.capsuleId, token, { targetUrl: run.targetUrl, timing: "none" }, failed);
  }
}
