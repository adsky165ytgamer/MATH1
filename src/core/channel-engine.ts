import type { Channel, GithubRelease, ReleaseMetadata } from "../types/index.ts";

/**
 * MATH1 channel policy:
 *  1. metadata.channel, if present, wins.
 *  2. else GitHub prerelease=false -> stable.
 *  3. else prerelease=true -> alpha if tag contains "alpha", otherwise beta.
 * Drafts never reach here (filtered earlier). Alpha is classified but never offered.
 */
export function classifyChannel(r: GithubRelease, m: ReleaseMetadata): Channel {
  if (m.channel) return m.channel;
  if (!r.prerelease) return "stable";
  return /alpha/i.test(r.tagName) ? "alpha" : "beta";
}

/** Stable users see stable only. Beta users (opt-in) see stable + beta. Alpha is never offered. */
export function isChannelAllowed(releaseChannel: Channel, requested: "stable" | "beta"): boolean {
  if (releaseChannel === "stable") return true;
  return releaseChannel === "beta" && requested === "beta";
}
