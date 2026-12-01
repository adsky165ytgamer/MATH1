import type { GithubRelease } from "../src/types/index.ts";

export const SHA = "a".repeat(64);
export const meta = (o: Record<string, unknown> = {}) =>
  `Notes here\n<!-- math1\n${JSON.stringify({ versionName: "3.1.0", versionCode: 31, vVersion: "1.6", minSdk: 24, compileSdk: 35, targetSdk: 35, sha256: SHA, ...o })}\n-->`;

export const apk = (o: Record<string, unknown> = {}) => ({
  id: 1, name: "app-release.apk", size: 1000, contentType: "application/vnd.android.package-archive",
  state: "uploaded", downloadUrl: "https://github.com/o/r/releases/download/v3.1.0/app-release.apk", ...o,
});

export const release = (o: Partial<GithubRelease> = {}): GithubRelease => ({
  id: 10, tagName: "v3.1.0", name: "3.1.0", body: meta(), draft: false, prerelease: false,
  publishedAt: "2026-11-01T00:00:00Z", assets: [apk() as any], ...o,
});

// Raw GitHub API shape (snake_case) for Worker-flow tests
export const rawRelease = (o: Record<string, unknown> = {}, metaOver: Record<string, unknown> = {}) => ({
  id: 10, tag_name: "v3.1.0", name: "3.1.0", body: meta(metaOver), draft: false, prerelease: false,
  published_at: "2026-11-01T00:00:00Z",
  assets: [{ id: 1, name: "app.apk", size: 1000, content_type: "application/vnd.android.package-archive", state: "uploaded", browser_download_url: "https://github.com/o/r/releases/download/v/app.apk" }],
  ...o,
});
