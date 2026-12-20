// Run with Node 24: node --test tests/week-generation.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./run-log-dates") {
      return {
        url: "data:text/javascript,export%20const%20runLogToday%20%3D%20()%20%3D%3E%20'2026-12-20'",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});

const { shouldGenerateMissingWeek } = await import("../src/lib/week-calendar.ts");
hook.deregister();

test("allows a missing current week and upcoming week to be generated", () => {
  const current = "2026-12-14";
  const next = "2026-12-21";
  assert.equal(shouldGenerateMissingWeek(current, current, next), true);
  assert.equal(shouldGenerateMissingWeek(next, current, next), true);
  assert.equal(shouldGenerateMissingWeek(undefined, current, next), true);
});

test("does not automatically recreate an arbitrary historical week", () => {
  assert.equal(shouldGenerateMissingWeek("2026-12-07", "2026-12-14", "2026-12-21"), false);
});
