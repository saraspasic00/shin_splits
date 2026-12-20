import { z } from "zod";

export const manualRunRequestSchema = z.strictObject({
  planId: z.uuid(),
  sessionId: z.uuid(),
  expectedRevision: z.number().int().min(0),
  actualMinutes: z.number().int().min(1).max(1440),
  perceivedEffort: z.number().int().min(1).max(10).nullable(),
  note: z.string().trim().max(1000),
});

export const manualRunDeleteRequestSchema = z.strictObject({
  planId: z.uuid(),
  sessionId: z.uuid(),
  expectedRevision: z.number().int().positive(),
});

export const savedManualRunSchema = z.object({
  id: z.uuid(),
  planId: z.uuid(),
  sessionId: z.uuid(),
  completedOn: z.iso.date(),
  actualMinutes: z.number().int().min(1).max(1440),
  perceivedEffort: z.number().int().min(1).max(10).nullable(),
  note: z.string(),
  revision: z.number().int().positive(),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const manualRunReceiptSchema = z.object({
  status: z.literal("saved"),
  run: savedManualRunSchema,
});

export const manualRunDeleteReceiptSchema = z.object({
  status: z.literal("deleted"),
  id: z.uuid(),
  planId: z.uuid(),
  sessionId: z.uuid(),
});

const rowSchema = z.object({
  id: z.uuid(),
  plan_id: z.uuid(),
  session_id: z.uuid(),
  completed_on: z.iso.date(),
  actual_minutes: z.number().int(),
  perceived_effort: z.number().int().nullable(),
  note: z.string(),
  revision: z.number().int().positive(),
  updated_at: z.iso.datetime({ offset: true }),
});

export function manualRunFromRow(value: unknown): SavedManualRun {
  const row = rowSchema.parse(value);
  return savedManualRunSchema.parse({
    id: row.id,
    planId: row.plan_id,
    sessionId: row.session_id,
    completedOn: row.completed_on,
    actualMinutes: row.actual_minutes,
    perceivedEffort: row.perceived_effort,
    note: row.note,
    revision: row.revision,
    updatedAt: row.updated_at,
  });
}

export function sameManualRun(
  left: SavedManualRun,
  right: z.infer<typeof manualRunRequestSchema>,
) {
  return left.planId === right.planId
    && left.sessionId === right.sessionId
    && left.actualMinutes === right.actualMinutes
    && left.perceivedEffort === right.perceivedEffort
    && left.note === right.note;
}

export type SavedManualRun = z.infer<typeof savedManualRunSchema>;
export type ManualRunRequest = z.infer<typeof manualRunRequestSchema>;
export type ManualRunDeleteRequest = z.infer<typeof manualRunDeleteRequestSchema>;
