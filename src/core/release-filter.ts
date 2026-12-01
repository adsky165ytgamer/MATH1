import type { Channel, FilterOutcome, GithubAsset, GithubRelease, ReleaseMetadata, RejectReason } from "../types/index.ts";
import { isValidVVersion } from "./version-engine.ts";

/** Developer block marker: this EXACT string anywhere in the release description. */
export const BLOCK_MARKER = "<!-- math1:block -->";
/** Metadata block in the release description: <!-- math1 \n { json } \n --> */
export const META_RE = /<!--\s*math1\s*\n([\s\S]*?)-->/;

const APK_TYPES = new Set(["application/vnd.android.package-archive", "application/octet-stream"]);
const SHA_RE = /^[0-9a-f]{64}$/i;
const isInt = (v: unknown, min: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min;

export function parseMetadata(body: string): { metadata?: ReleaseMetadata; error?: string } {
  const m = META_RE.exec(body);
  if (!m) return { error: "No math1 metadata block found." };
  let o: any;
  try { o = JSON.parse(m[1]); } catch { return { error: "Metadata is not valid JSON." }; }
  if (typeof o !== "object" || o === null || Array.isArray(o)) return { error: "Metadata must be an object." };
  if (typeof o.versionName !== "string" || !o.versionName || o.versionName.length > 64) return { error: "versionName invalid." };
  if (!isInt(o.versionCode, 1)) return { error: "versionCode invalid." };
  if (!isInt(o.minSdk, 1)) return { error: "minSdk invalid." };
  if (o.vVersion !== undefined && !isValidVVersion(o.vVersion)) return { error: "vVersion invalid." };
  if (o.compileSdk !== undefined && !isInt(o.compileSdk, 1)) return { error: "compileSdk invalid." };
  if (o.targetSdk !== undefined && !isInt(o.targetSdk, 1)) return { error: "targetSdk invalid." };
  if (o.sha256 !== undefined && (typeof o.sha256 !== "string" || !SHA_RE.test(o.sha256))) return { error: "sha256 invalid." };
  if (o.channel !== undefined && !["stable", "beta", "alpha"].includes(o.channel)) return { error: "channel invalid." };
  return {
    metadata: {
      versionName: o.versionName, versionCode: o.versionCode, minSdk: o.minSdk,
      ...(o.vVersion !== undefined ? { vVersion: o.vVersion } : {}),
      ...(o.compileSdk !== undefined ? { compileSdk: o.compileSdk } : {}),
      ...(o.targetSdk !== undefined ? { targetSdk: o.targetSdk } : {}),
      ...(o.sha256 !== undefined ? { sha256: o.sha256.toLowerCase() } : {}),
      ...(o.channel !== undefined ? { channel: o.channel as Channel } : {}),
    },
  };
}

/** APK policy: state=uploaded, name ends .apk, size>0, allowed content type, https github.com URL. */
export function isValidApkAsset(a: GithubAsset): boolean {
  return (
    a.state === "uploaded" && a.size > 0 &&
    a.name.toLowerCase().endsWith(".apk") &&
    APK_TYPES.has(a.contentType.toLowerCase()) &&
    a.downloadUrl.startsWith("https://github.com/")
  );
}

export function filterRelease(r: GithubRelease): FilterOutcome {
  const reasons: RejectReason[] = [];
  if (r.draft) return { ok: false, reasons: ["DRAFT"] };
  if (r.body.includes(BLOCK_MARKER)) return { ok: false, reasons: ["BLOCKED"] };
  if (r.assets.length === 0) return { ok: false, reasons: ["SOURCE_ONLY"] };
  const apks = r.assets.filter(isValidApkAsset);
  if (apks.length === 0) return { ok: false, reasons: ["NO_VALID_APK"] };
  if (apks.length > 1) return { ok: false, reasons: ["AMBIGUOUS_APK"] };
  const apk = apks[0];
  const { metadata, error } = parseMetadata(r.body);
  if (!metadata) return { ok: false, reasons: ["INVALID_METADATA"], detail: error };
  const digest = apk.digest?.toLowerCase().startsWith("sha256:") ? apk.digest.slice(7) : undefined;
  const digestOk = digest !== undefined && SHA_RE.test(digest) ? digest : undefined;
  if (metadata.sha256 && digestOk && metadata.sha256 !== digestOk) reasons.push("SHA256_MISMATCH");
  const sha256 = metadata.sha256 ?? digestOk;
  if (!sha256) reasons.push("MISSING_SHA256");
  if (reasons.length) return { ok: false, reasons, metadata };
  return { ok: true, reasons: [], metadata, apk, sha256 };
}
