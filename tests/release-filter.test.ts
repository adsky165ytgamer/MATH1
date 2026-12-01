import test from "node:test";
import assert from "node:assert/strict";
import { filterRelease, BLOCK_MARKER } from "../src/core/release-filter.ts";
import { classifyChannel } from "../src/core/channel-engine.ts";
import { release, meta, apk } from "./fixtures.ts";

test("valid stable release", () => {
  const r = release(); const f = filterRelease(r);
  assert.equal(f.ok, true); assert.equal(classifyChannel(r, f.metadata!), "stable");
});
test("valid beta release", () => {
  const r = release({ prerelease: true, tagName: "v3.2.0-beta.1" }); const f = filterRelease(r);
  assert.equal(f.ok, true); assert.equal(classifyChannel(r, f.metadata!), "beta");
});
test("alpha classified", () => {
  const r = release({ prerelease: true, tagName: "v3.2.0-alpha.1" });
  assert.equal(classifyChannel(r, filterRelease(r).metadata!), "alpha");
});
test("draft rejected", () => assert.deepEqual(filterRelease(release({ draft: true })).reasons, ["DRAFT"]));
test("blocked rejected (exact marker only)", () => {
  assert.deepEqual(filterRelease(release({ body: meta() + BLOCK_MARKER })).reasons, ["BLOCKED"]);
  assert.equal(filterRelease(release({ body: meta() + " this is blocked maybe" })).ok, true);
});
test("source-only (no assets)", () => assert.deepEqual(filterRelease(release({ assets: [] })).reasons, ["SOURCE_ONLY"]));
test("missing APK (zip only)", () =>
  assert.deepEqual(filterRelease(release({ assets: [apk({ name: "src.zip" }) as any] })).reasons, ["NO_VALID_APK"]));
test("invalid metadata", () => {
  assert.deepEqual(filterRelease(release({ body: "no metadata" })).reasons, ["INVALID_METADATA"]);
  assert.deepEqual(filterRelease(release({ body: meta({ versionCode: "x" }) })).reasons, ["INVALID_METADATA"]);
});
test("sha256 from GitHub digest, and mismatch", () => {
  const withDigest = release({ body: meta({ sha256: undefined }), assets: [apk({ digest: "sha256:" + "b".repeat(64) }) as any] });
  assert.equal(filterRelease(withDigest).sha256, "b".repeat(64));
  const mismatch = release({ assets: [apk({ digest: "sha256:" + "b".repeat(64) }) as any] });
  assert.deepEqual(filterRelease(mismatch).reasons, ["SHA256_MISMATCH"]);
  assert.deepEqual(filterRelease(release({ body: meta({ sha256: undefined }) })).reasons, ["MISSING_SHA256"]);
});
