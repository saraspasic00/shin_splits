import assert from "node:assert/strict";
import test from "node:test";
import { chooseWeek } from "../src/lib/follow-up-policy.ts";

const profile = {
  experience: "regular",
  goal: "consistency",
  currentWeeklyMinutes: 120,
  maxSessionMinutes: 60,
};

const manual = {
  date: "2026-12-14",
  source: "manual",
  plannedMinutes: null,
  actualMinutes: 32,
  plannedEffort: null,
  perceivedEffort: 9,
};

test("a single hard manual run does not count as repeated hard effort", async t => {
  const host = process.env.OLLAMA_BASE_URL;
  delete process.env.OLLAMA_BASE_URL;
  t.after(() => {
    if (host !== undefined) process.env.OLLAMA_BASE_URL = host;
  });
  assert.deepEqual(await chooseWeek(profile, [], [manual]), {
    choice: "keep",
    source: "baseline",
  });
});

test("repeated hard manual runs enter the deterministic fallback", async t => {
  const host = process.env.OLLAMA_BASE_URL;
  delete process.env.OLLAMA_BASE_URL;
  t.after(() => {
    if (host !== undefined) process.env.OLLAMA_BASE_URL = host;
  });
  const second = { ...manual, date: "2026-12-16", actualMinutes: 30 };
  assert.deepEqual(await chooseWeek(profile, [], [manual, second]), {
    choice: "shorten",
    source: "fallback",
  });
});

test("manual runs reach Ollama as unscheduled actual activity", async t => {
  const original = { ...process.env };
  t.after(() => {
    for (const key of ["OLLAMA_BASE_URL", "OLLAMA_MODEL"]) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });
  process.env.OLLAMA_BASE_URL = "http://localhost:11434";
  process.env.OLLAMA_MODEL = "fixture";

  let received;
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const request = JSON.parse(init.body);
    received = JSON.parse(request.messages[1].content);
    return Response.json({ message: { content: '{"choice":"keep"}' } });
  });

  const second = { ...manual, date: "2026-12-16", perceivedEffort: 8 };
  const decision = await chooseWeek(profile, [], [manual, second]);
  assert.deepEqual(decision, { choice: "keep", source: "ollama" });
  assert.deepEqual(received.completedRunsOldestFirst, [manual, second]);
  assert.equal(received.completedRunsOldestFirst[0].plannedMinutes, null);
  assert.equal(received.completedRunsOldestFirst[0].plannedEffort, null);
});
