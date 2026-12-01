export type Channel = "stable" | "beta" | "alpha";

export interface Env {
  APPS: string;
  DEBUG?: string;
  GKEY?: string; // GitHub token, stored as a Worker secret
}

export interface AppConfig {
  owner: string;
  repo: string;
  targetSdkPolicy?: { min?: number; max?: number };
}

export interface GithubAsset {
  id: number;
  name: string;
  size: number;
  contentType: string;
  state: string;
  downloadUrl: string;
  digest?: string;
  downloadCount?: number;
  updatedAt?: string;
}

export interface GithubRelease {
  id: number;
  tagName: string;
  name: string;
  body: string;
  draft: boolean;
  prerelease: boolean;
  publishedAt: string | null;
  assets: GithubAsset[];
}

export interface ReleaseMetadata {
  versionName: string;
  versionCode: number;
  vVersion?: string;
  minSdk: number;
  compileSdk?: number;
  targetSdk?: number;
  sha256?: string;
  channel?: Channel;
}

export type RejectReason =
  | "DRAFT"
  | "BLOCKED"
  | "SOURCE_ONLY"
  | "NO_VALID_APK"
  | "AMBIGUOUS_APK"
  | "INVALID_METADATA"
  | "MISSING_SHA256"
  | "SHA256_MISMATCH";

export type CompatResult =
  | "COMPATIBLE"
  | "INCOMPATIBLE_MIN_SDK"
  | "INCOMPATIBLE_TARGET_POLICY"
  | "INVALID_METADATA"
  | "UNKNOWN_COMPATIBILITY";

export interface Candidate {
  channel: Channel;
  versionName: string;
  versionCode: number;
  vVersion?: string;
  releaseNotes: string;
  downloadUrl: string;
  sha256: string;
  size: number;
  publishedAt: string | null;
  tag: string;
}

export interface FilterOutcome {
  ok: boolean;
  reasons: RejectReason[];
  detail?: string;
  metadata?: ReleaseMetadata;
  apk?: GithubAsset;
  sha256?: string;
}

export interface UpdateRequest {
  appId: string;
  currentVersion: { versionName: string; versionCode: number; vVersion?: string };
  device: { sdk: number };
  channel: "stable" | "beta";
}
