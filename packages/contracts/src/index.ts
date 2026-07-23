import { z } from "zod";

export const jsonValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(jsonValueSchema), z.record(z.string(), jsonValueSchema)]),
);

export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

export const createInboxSchema = z.object({
  name: z.string().trim().min(1).max(80).default("Untitled incident"),
  redactionKeys: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});

export const createCapsuleSchema = z.object({
  name: z.string().trim().min(1).max(120),
  note: z.string().max(4000).default(""),
  eventIds: z.array(z.string().uuid()).min(1).max(100),
});

export const capsuleEventInputSchema = z.object({
  id: z.string().uuid(),
  position: z.number().int().min(0),
  enabled: z.boolean(),
  relativeDelayMs: z.number().int().min(0).max(300_000),
});

export const updateCapsuleSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  note: z.string().max(4000).optional(),
  events: z.array(capsuleEventInputSchema).min(1).max(100).optional(),
});

export const startReplaySchema = z.object({
  targetUrl: z.string().url().max(2048),
  timing: z.enum(["none", "original"]).default("none"),
});

export const fixtureEventSchema = z.object({
  id: z.string(),
  method: z.string(),
  relativeDelayMs: z.number().int().nonnegative(),
  expectedStatus: z.number().int().min(100).max(599).optional(),
  headers: z.record(z.string(), jsonValueSchema),
  query: z.record(z.string(), jsonValueSchema),
  body: jsonValueSchema,
});

export const fixtureSchema = z.object({
  schemaVersion: z.literal(1),
  capsule: z.object({ name: z.string(), note: z.string(), createdAt: z.string() }),
  events: z.array(fixtureEventSchema),
});

export type CreateInboxInput = z.infer<typeof createInboxSchema>;
export type CreateCapsuleInput = z.infer<typeof createCapsuleSchema>;
export type UpdateCapsuleInput = z.infer<typeof updateCapsuleSchema>;
export type StartReplayInput = z.infer<typeof startReplaySchema>;
export type CapsuleFixture = z.infer<typeof fixtureSchema>;

export type LiveMessage =
  | { type: "event.created"; inboxId: string; event: unknown }
  | { type: "replay.progress"; inboxId: string; run: unknown };
