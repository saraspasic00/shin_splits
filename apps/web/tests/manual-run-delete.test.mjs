import assert from "node:assert/strict";
import test from "node:test";
import {
  manualRunDeleteReceiptSchema,
  manualRunDeleteRequestSchema,
} from "../src/lib/schemas/manual-run.ts";

const valid = {
  planId: "53c56d11-a907-4f91-8d32-0144391df388",
  sessionId: "78106abe-b56b-4bbb-bf3d-2b4336faa537",
  expectedRevision: 1,
};

test("manual run deletion requires a positive saved revision", () => {
  assert.equal(manualRunDeleteRequestSchema.safeParse(valid).success, true);
  assert.equal(manualRunDeleteRequestSchema.safeParse({ ...valid, expectedRevision: 0 }).success, false);
  assert.equal(manualRunDeleteRequestSchema.safeParse({ ...valid, userId: "attacker" }).success, false);
});

test("deletion receipt is tied to the requested plan and rest-day session", () => {
  const receipt = {
    status: "deleted",
    id: "f1dfd3d8-df43-4fc7-8a5e-2ad0d76cc215",
    planId: valid.planId,
    sessionId: valid.sessionId,
  };
  assert.equal(manualRunDeleteReceiptSchema.safeParse(receipt).success, true);
  assert.equal(manualRunDeleteReceiptSchema.safeParse({ ...receipt, status: "saved" }).success, false);
});
