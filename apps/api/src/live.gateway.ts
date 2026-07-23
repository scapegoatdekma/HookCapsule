import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import Redis from "ioredis";
import { PrismaService } from "./prisma.service";
import { config } from "./config";
import { safeDigestEqual } from "./security";

@Injectable()
@WebSocketGateway({ cors: { origin: true }, namespace: "/live" })
export class LiveGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private subscriber = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  private publisher = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.subscriber.subscribe("hookcapsule:live");
    this.subscriber.on("message", (_channel, raw) => {
      const message = JSON.parse(raw) as { inboxId: string };
      this.server.to(message.inboxId).emit("message", message);
    });
    this.server?.use(async (socket: Socket, next) => {
      const inboxId = String(socket.handshake.auth.inboxId ?? "");
      const token = String(socket.handshake.auth.token ?? "");
      const inbox = await this.prisma.inbox.findUnique({ where: { id: inboxId } });
      if (!inbox || inbox.expiresAt <= new Date() || !safeDigestEqual(token, inbox.managementTokenDigest)) return next(new Error("unauthorized"));
      socket.join(inboxId);
      next();
    });
  }
  async publish(message: Record<string, unknown>) { await this.publisher.publish("hookcapsule:live", JSON.stringify(message)); }
  async onModuleDestroy() { await this.subscriber.quit(); await this.publisher.quit(); }
}
