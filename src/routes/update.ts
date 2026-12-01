import { ApiError } from "../utils/errors.ts";
import { API_NAME, API_VERSION, json } from "../utils/response.ts";
import { validateUpdateRequest } from "../utils/validation.ts";
import { fetchReleases } from "../services/github.ts";
import { filterRelease, META_RE } from "../core/release-filter.ts";
import { evaluateCompatibility } from "../core/compatibility-engine.ts";
import { classifyChannel, isChannelAllowed } from "../core/channel-engine.ts";
import { isNewerVersionCode } from "../core/version-engine.ts";
import type { AppConfig, Candidate, Env } from "../types/index.ts";

const MAX_BODY = 4096;

function loadApp(env: Env, appId: string): AppConfig {
  let apps: Record<string, AppConfig>;
  try { apps = JSON.parse(env.APPS); } catch { throw new ApiError(500, "SERVER_MISCONFIGURED", "Server app registry is misconfigured."); }
  const cfg = apps?.[appId];
  if (!cfg || typeof cfg.owner !== "string" || typeof cfg.repo !== "string") throw new ApiError(404, "UNKNOWN_APP", "Unknown appId.");
  return cfg;
}

async function readBody(request: Request): Promise<unknown> {
  const ct = request.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().includes("application/json")) throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json.");
  const len = Number(request.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) throw new ApiError(413, "BODY_TOO_LARGE", "Request body too large.");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new ApiError(413, "BODY_TOO_LARGE", "Request body too large.");
  try { return JSON.parse(text); } catch { throw new ApiError(400, "INVALID_JSON", "Body is not valid JSON."); }
}

function section(c: Candidate | undefined, current: number) {
  if (!c || !isNewerVersionCode(c.versionCode, current)) return { updateAvailable: false };
  return {
    updateAvailable: true,
    versionName: c.versionName, versionCode: c.versionCode,
    ...(c.vVersion !== undefined ? { vVersion: c.vVersion } : {}),
    releaseNotes: c.releaseNotes, downloadUrl: c.downloadUrl, sha256: c.sha256,
    sizeBytes: c.size, publishedAt: c.publishedAt,
  };
}

export async function handleUpdateCheck(request: Request, env: Env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const req = validateUpdateRequest(await readBody(request));          // stage 3
  const app = loadApp(env, req.appId);                                  // stage 4
  const releases = await fetchReleases(app, env.GKEY, fetchImpl);       // stage 5

  const best: Partial<Record<"stable" | "beta", Candidate>> = {};
  const rejected: { tag: string; reasons: string[]; detail?: string }[] = [];

  for (const r of releases) {
    const f = filterRelease(r);                                         // stage 6
    if (!f.ok || !f.metadata || !f.apk || !f.sha256) { rejected.push({ tag: r.tagName, reasons: f.reasons, detail: f.detail }); continue; }
    const compat = evaluateCompatibility(f.metadata, req.device.sdk, app.targetSdkPolicy); // stage 8
    if (compat !== "COMPATIBLE") { rejected.push({ tag: r.tagName, reasons: [compat] }); continue; }
    const channel = classifyChannel(r, f.metadata);                     // stage 9
    if (!isChannelAllowed(channel, req.channel) || channel === "alpha") { rejected.push({ tag: r.tagName, reasons: [`CHANNEL_${channel.toUpperCase()}_NOT_REQUESTED`] }); continue; }
    const cand: Candidate = {
      channel, versionName: f.metadata.versionName, versionCode: f.metadata.versionCode, vVersion: f.metadata.vVersion,
      releaseNotes: r.body.replace(META_RE, "").trim().slice(0, 2000),
      downloadUrl: f.apk.downloadUrl, sha256: f.sha256, size: f.apk.size, publishedAt: r.publishedAt, tag: r.tagName,
    };
    const key = channel as "stable" | "beta";
    const prev = best[key];
    if (!prev || cand.versionCode > prev.versionCode) best[key] = cand;  // stage 7 (versionCode ordering)
  }

  const body: Record<string, unknown> = {                               // stage 10
    success: true, api: API_NAME, apiVersion: API_VERSION,
    appId: req.appId, currentVersion: req.currentVersion, requestedChannel: req.channel,
    stable: section(best.stable, req.currentVersion.versionCode),
    beta: req.channel === "beta" ? section(best.beta, req.currentVersion.versionCode) : { updateAvailable: false },
  };
  if (env.DEBUG === "true") body.debug = { rejected };
  return json(body);                                                    // stage 11
}
