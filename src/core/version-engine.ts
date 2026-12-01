import { VVERSION_RE } from "../utils/validation.ts";

/** Android's rule: an update must have a strictly higher versionCode. */
export function isNewerVersionCode(candidate: number, current: number): boolean {
  return candidate > current;
}

/**
 * vVersion ordering is NOT defined yet (needs owner approval).
 * We only validate that it is a safe token and preserve it verbatim.
 */
export function isValidVVersion(v: unknown): v is string {
  return typeof v === "string" && VVERSION_RE.test(v);
}
