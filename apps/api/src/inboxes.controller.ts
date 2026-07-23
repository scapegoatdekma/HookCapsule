import { Body, Controller, Delete, Get, Headers, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { createInboxSchema } from "@hookcapsule/contracts";
import { InboxesService } from "./inboxes.service";
import { bearer, ApiException } from "./http";

@Controller()
export class InboxesController {
  constructor(private inboxes: InboxesService) {}

  @Get("health")
  health() { return { status: "ok" }; }

  @Post("inboxes")
  create(@Body() body: unknown) { const input = createInboxSchema.parse(body); return this.inboxes.create(input.name, input.redactionKeys); }

  @Get("inboxes/:id")
  async get(@Param("id") id: string, @Req() req: Request) {
    const inbox = await this.inboxes.managedInbox(id, bearer(req));
    return { id: inbox.id, name: inbox.name, expiresAt: inbox.expiresAt, createdAt: inbox.createdAt, redactionKeys: inbox.redactionRules.map((r) => r.key) };
  }

  @Delete("inboxes/:id")
  async remove(@Param("id") id: string, @Req() req: Request, @Res() res: Response) {
    await this.inboxes.remove(id, bearer(req));
    return res.status(204).send();
  }

  @Get("inboxes/:id/events")
  events(@Param("id") id: string, @Req() req: Request, @Query("cursor") cursor?: string, @Query("method") method?: string, @Query("q") q?: string) {
    return this.inboxes.events(id, bearer(req), cursor, method, q);
  }

  @Get("inboxes/:id/events/:eventId")
  async event(@Param("id") id: string, @Param("eventId") eventId: string, @Req() req: Request) {
    return this.inboxes.event(id, eventId, bearer(req));
  }

  @Post("hooks/:ingestToken")
  ingest(@Param("ingestToken") token: string, @Body() body: unknown, @Headers() rawHeaders: Record<string, string>, @Query() query: Record<string, unknown>, @Req() req: Request) {
    const contentType = String(req.headers["content-type"] ?? "").split(";")[0];
    if (contentType !== "application/json" && !contentType.endsWith("+json")) throw new ApiException(415, "UNSUPPORTED_MEDIA_TYPE", "Only JSON webhook payloads are accepted");
    const headers = Object.fromEntries(Object.entries(rawHeaders).filter(([key]) => !["host", "content-length", "connection"].includes(key)));
    const payloadSize = Buffer.byteLength(JSON.stringify(body));
    if (payloadSize > 262_144) throw new ApiException(413, "PAYLOAD_TOO_LARGE", "Payload exceeds 256 KB");
    return this.inboxes.ingest(token, body, headers, query, contentType, payloadSize);
  }

}
