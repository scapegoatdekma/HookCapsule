import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "./prisma.service";
import { config } from "./config";
import { ApiException } from "./http";
import { eventType, issueToken, redactValue, safeDigestEqual, tokenDigest } from "./security";
import { LiveGateway } from "./live.gateway";

@Injectable()
export class InboxesService {
  constructor(private prisma: PrismaService, private live: LiveGateway) {}

  async create(name: string, redactionKeys: string[]) {
    const ingestToken = issueToken();
    const managementToken = issueToken();
    const inbox = await this.prisma.inbox.create({
      data: {
        name,
        ingestTokenDigest: tokenDigest(ingestToken),
        managementTokenDigest: tokenDigest(managementToken),
        expiresAt: new Date(Date.now() + 86_400_000),
        redactionRules: { create: [...new Set(redactionKeys.map((key) => key.trim().toLowerCase()))].map((key) => ({ key })) },
      },
    });
    return { id: inbox.id, name: inbox.name, expiresAt: inbox.expiresAt, ingestUrl: `${config.publicApiUrl}/hooks/${ingestToken}`, managementToken };
  }

  async managedInbox(id: string, token: string) {
    const inbox = await this.prisma.inbox.findUnique({ where: { id }, include: { redactionRules: true } });
    if (!inbox || !safeDigestEqual(token, inbox.managementTokenDigest)) throw new ApiException(404, "INBOX_NOT_FOUND", "Inbox was not found");
    if (inbox.expiresAt <= new Date()) throw new ApiException(410, "INBOX_EXPIRED", "Inbox has expired");
    return inbox;
  }

  async ingest(ingestToken: string, body: unknown, headers: Record<string, unknown>, query: Record<string, unknown>, contentType: string, payloadSize: number) {
    const inbox = await this.prisma.inbox.findUnique({ where: { ingestTokenDigest: tokenDigest(ingestToken) }, include: { redactionRules: true } });
    if (!inbox) throw new ApiException(404, "INGEST_TOKEN_INVALID", "Ingest token is unknown");
    if (inbox.expiresAt <= new Date()) throw new ApiException(410, "INGEST_TOKEN_EXPIRED", "Ingest token has expired");
    const keys = inbox.redactionRules.map((rule) => rule.key);
    const safeHeaders = redactValue(headers, inbox.id, keys) as Prisma.InputJsonValue;
    const safeQuery = redactValue(query, inbox.id, keys) as Prisma.InputJsonValue;
    const safeBody = redactValue(body, inbox.id, keys) as Prisma.InputJsonValue;
    const created = await this.prisma.event.create({ data: {
      inboxId: inbox.id, method: "POST", headers: safeHeaders, query: safeQuery, body: safeBody,
      contentType, payloadSize, eventType: eventType(safeHeaders as Record<string, unknown>, safeBody, contentType),
    }});
    await this.live.publish({ type: "event.created", inboxId: inbox.id, event: created });
    return { accepted: true, eventId: created.id };
  }

  async events(id: string, token: string, cursor?: string, method?: string, search?: string) {
    await this.managedInbox(id, token);
    const where: Prisma.EventWhereInput = { inboxId: id, ...(method ? { method: method.toUpperCase() } : {}) };
    const rows = await this.prisma.event.findMany({ where, orderBy: [{ receivedAt: "desc" }, { id: "desc" }], take: 101, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    const filtered = search ? rows.filter((row) => JSON.stringify([row.body, row.headers, row.query]).toLowerCase().includes(search.toLowerCase())) : rows;
    return { items: filtered.slice(0, 100), nextCursor: rows.length > 100 ? rows[99]?.id : null };
  }

  async remove(id: string, token: string) {
    await this.managedInbox(id, token);
    await this.prisma.inbox.delete({ where: { id } });
  }

  async event(id: string, eventId: string, token: string) {
    await this.managedInbox(id, token);
    const result = await this.prisma.event.findFirst({ where: { id: eventId, inboxId: id } });
    if (!result) throw new ApiException(404, "EVENT_NOT_FOUND", "Event was not found");
    return result;
  }
}
