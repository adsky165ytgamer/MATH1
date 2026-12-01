import test from "node:test";
import assert from "node:assert/strict";
import { isNewerVersionCode, isValidVVersion } from "../src/core/version-engine.ts";
import { handleUpdateCheck } from "../src/routes/update.ts";
import { rawRelease } from "./fixtures.ts";
import { errorResponse } from "../src/utils/response.ts";

// Mirrors src/index.ts: ApiErrors become JSON error responses.
const run = async (r: Request, e: any, f: typeof fetch) => { try { return await handleUpdateCheck(r, e, f); } catch (x) { return errorResponse(x); } };

test("versionCode ordering", () => {
  assert.equal(isNewerVersionCode(31, 30), true);
  assert.equal(isNewerVersionCode(30, 30), false);
  assert.equal(isNewerVersionCode(29, 30), false); // older version
});
test("vVersion only validated", () => {
  assert.equal(isValidVVersion("1.6"), true);
  assert.equal(isValidVVersion("1.6; drop"), false);
});

const env = { APPS: JSON.stringify({ app: { owner: "o", repo: "r" } }), DEBUG: "true" };
const req = (body: unknown, raw = false) => new Request("https://x/api/v1/update/check", {
  method: "POST", headers: { "content-type": "application/json" }, body: raw ? (body as string) : JSON.stringify(body),
});
const good = { appId: "app", currentVersion: { versionName: "3.0.0", versionCode: 30 }, device: { sdk: 34 } };
const gh = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  (async () => new Response(JSON.stringify(data), { status, headers })) as unknown as typeof fetch;

test("flow: stable update found, beta hidden from stable user", async () => {
  const f = gh([rawRelease(), rawRelease({ id: 11, tag_name: "v3.2.0-beta", prerelease: true }, { versionCode: 32, versionName: "3.2.0" })]);
  const body: any = await (await handleUpdateCheck(req(good), env, f)).json();
  assert.equal(body.stable.updateAvailable, true); assert.equal(body.stable.versionCode, 31);
  assert.equal(body.beta.updateAvailable, false);
});
test("flow: beta opt-in gets beta", async () => {
  const f = gh([rawRelease(), rawRelease({ id: 11, tag_name: "v3.2.0-beta", prerelease: true }, { versionCode: 32, versionName: "3.2.0" })]);
  const body: any = await (await handleUpdateCheck(req({ ...good, channel: "beta" }), env, f)).json();
  assert.equal(body.beta.versionCode, 32);
});
test("flow: no update when current is newest", async () => {
  const body: any = await (await handleUpdateCheck(req({ ...good, currentVersion: { versionName: "3.1.0", versionCode: 31 } }), env, gh([rawRelease()]))).json();
  assert.equal(body.stable.updateAvailable, false);
});
test("flow: GitHub failure is an error, not 'no update'", async () => {
  const res = await run(req(good), env, gh({}, 500));
  assert.equal(res.status, 502); assert.equal(((await res.json()) as any).success, false);
});
test("flow: GitHub rate limit", async () => {
  const res = await run(req(good), env, gh({}, 403, { "x-ratelimit-remaining": "0" }));
  assert.equal(res.status, 503); assert.ok(res.headers.get("Retry-After"));
});
test("flow: malformed requests", async () => {
  const bad = async (r: Request) => { return (await run(r, env, gh([]))).status };
  assert.equal(await bad(req("{nope", true)), 400);
  assert.equal(await bad(req({ appId: "app" })), 400);
  assert.equal(await bad(req({ ...good, appId: "ghost" })), 404);
  assert.equal(await bad(req("x".repeat(5000), true)), 413);
});
