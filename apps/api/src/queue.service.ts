import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Queue } from "bullmq";
import Redis from "ioredis";
import { config } from "./config";

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private connection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  replay = new Queue("hookcapsule-replay", { connection: this.connection });
  maintenance = new Queue("hookcapsule-maintenance", { connection: this.connection });
  async onModuleInit() {
    await this.maintenance.upsertJobScheduler("expired-inboxes", { every: 3_600_000 }, { name: "cleanup", data: {} });
  }
  async onModuleDestroy() { await this.replay.close(); await this.maintenance.close(); await this.connection.quit(); }
}
