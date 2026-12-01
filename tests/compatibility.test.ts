import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCompatibility as ev } from "../src/core/compatibility-engine.ts";

const m = { versionName: "1", versionCode: 1, minSdk: 24, targetSdk: 35 };
test("compatible", () => assert.equal(ev(m, 34), "COMPATIBLE"));
test("min SDK mismatch", () => assert.equal(ev(m, 23), "INCOMPATIBLE_MIN_SDK"));
test("target policy mismatch", () => {
  assert.equal(ev(m, 34, { max: 34 }), "INCOMPATIBLE_TARGET_POLICY");
  assert.equal(ev(m, 34, { min: 36 }), "INCOMPATIBLE_TARGET_POLICY");
  assert.equal(ev({ ...m, targetSdk: undefined }, 34, { min: 30 }), "UNKNOWN_COMPATIBILITY");
});
test("compileSdk ignored", () => assert.equal(ev({ ...m, compileSdk: 99 } as any, 24), "COMPATIBLE"));
test("invalid / unknown", () => {
  assert.equal(ev({ ...m, minSdk: 0 }, 30), "INVALID_METADATA");
  assert.equal(ev(m, NaN), "UNKNOWN_COMPATIBILITY");
});
