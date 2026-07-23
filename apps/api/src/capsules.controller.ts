import { Body, Controller, Get, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { createCapsuleSchema, startReplaySchema, updateCapsuleSchema } from "@hookcapsule/contracts";
import { bearer } from "./http";
import { CapsulesService } from "./capsules.service";
import { ExportService } from "./export.service";

@Controller()
export class CapsulesController {
  constructor(private capsules: CapsulesService, private exports: ExportService) {}
  @Post("inboxes/:id/capsules") create(@Param("id") id: string, @Req() req: Request, @Body() body: unknown) { return this.capsules.create(id, bearer(req), createCapsuleSchema.parse(body)); }
  @Get("capsules/:id") get(@Param("id") id: string, @Req() req: Request) { return this.capsules.get(id, bearer(req)); }
  @Patch("capsules/:id") update(@Param("id") id: string, @Req() req: Request, @Body() body: unknown) { return this.capsules.update(id, bearer(req), updateCapsuleSchema.parse(body)); }
  @Post("capsules/:id/replays") replay(@Param("id") id: string, @Req() req: Request, @Body() body: unknown) { return this.capsules.replay(id, bearer(req), startReplaySchema.parse(body)); }
  @Get("replays/:id") run(@Param("id") id: string, @Req() req: Request) { return this.capsules.getRun(id, bearer(req)); }
  @Post("replays/:id/retry-failed") retry(@Param("id") id: string, @Req() req: Request) { return this.capsules.retryFailed(id, bearer(req)); }
  @Get("capsules/:id/export") export(@Param("id") id: string, @Req() req: Request, @Res() res: Response) { return this.exports.send(id, bearer(req), res); }
}
