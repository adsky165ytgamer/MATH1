import type { AppConfig, CompatResult, ReleaseMetadata } from "../types/index.ts";

/**
 * minSdk: hard rule. targetSdk: only checked against the developer's own MATH1 policy
 * (separate from Android's targetSdkVersion enforcement). compileSdk: informational only.
 * Android's package manager remains the final authority.
 */
export function evaluateCompatibility(
  m: ReleaseMetadata,
  deviceSdk: number,
  policy?: AppConfig["targetSdkPolicy"],
): CompatResult {
  if (!Number.isInteger(m.minSdk) || m.minSdk < 1) return "INVALID_METADATA";
  if (!Number.isInteger(deviceSdk) || deviceSdk < 1) return "UNKNOWN_COMPATIBILITY";
  if (m.minSdk > deviceSdk) return "INCOMPATIBLE_MIN_SDK";
  if (policy && (policy.min !== undefined || policy.max !== undefined)) {
    if (m.targetSdk === undefined) return "UNKNOWN_COMPATIBILITY";
    if (policy.min !== undefined && m.targetSdk < policy.min) return "INCOMPATIBLE_TARGET_POLICY";
    if (policy.max !== undefined && m.targetSdk > policy.max) return "INCOMPATIBLE_TARGET_POLICY";
  }
  return "COMPATIBLE";
}
