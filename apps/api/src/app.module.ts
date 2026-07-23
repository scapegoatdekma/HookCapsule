import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { LiveGateway } from "./live.gateway";
import { InboxesService } from "./inboxes.service";
import { InboxesController } from "./inboxes.controller";
import { QueueService } from "./queue.service";
import { CapsulesService } from "./capsules.service";
import { CapsulesController } from "./capsules.controller";
import { ExportService } from "./export.service";

@Module({
  controllers: [InboxesController, CapsulesController],
  providers: [PrismaService, LiveGateway, InboxesService, QueueService, CapsulesService, ExportService],
})
export class AppModule {}
