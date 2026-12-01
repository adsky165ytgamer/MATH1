import { ApiError } from "./errors.ts";
import type { UpdateRequest } from "../types/index.ts";

const APP_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
// vVersion: format is NOT yet defined by the owner, so we only check it is a safe token.
export const VVERSION_RE = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,31}$/;

const bad = (msg: string) => new ApiError(400, "INVALID_REQUEST", msg);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max = 2147483647): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export function validateUpdateRequest(raw: unknown): UpdateRequest {
  if (!isObj(raw)) throw bad("Body must be a JSON object.");
  const { appId, currentVersion, device, channel } = raw;
  if (typeof appId !== "string" || !APP_ID_RE.test(appId)) throw bad("appId is required (lowercase letters, digits, - or _).");
  if (!isObj(currentVersion)) throw bad("currentVersion is required.");
  const { versionName, versionCode, vVersion } = currentVersion;
  if (typeof versionName !== "string" || versionName.length < 1 || versionName.length > 64) throw bad("currentVersion.versionName is required (1-64 chars).");
  if (!isInt(versionCode, 0)) throw bad("currentVersion.versionCode must be a non-negative integer.");
  if (vVersion !== undefined && (typeof vVersion !== "string" || !VVERSION_RE.test(vVersion))) throw bad("currentVersion.vVersion has an invalid format.");
  if (!isObj(device) || !isInt(device.sdk, 1, 100)) throw bad("device.sdk must be an integer between 1 and 100.");
  if (channel !== undefined && channel !== "stable" && channel !== "beta") throw bad("channel must be 'stable' or 'beta'.");
  return {
    appId,
    currentVersion: { versionName, versionCode, ...(vVersion !== undefined ? { vVersion } : {}) },
    device: { sdk: device.sdk },
    channel: channel === "beta" ? "beta" : "stable",
  };
}
