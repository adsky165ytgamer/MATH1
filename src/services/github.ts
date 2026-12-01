import { ApiError } from "../utils/errors.ts";
import type { GithubAsset, GithubRelease } from "../types/index.ts";

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);

function normalizeAsset(a: any): GithubAsset | null {
  if (typeof a !== "object" || a === null) return null;
  return {
    id: Number(a.id) || 0, name: str(a.name), size: Number(a.size) || 0,
    contentType: str(a.content_type), state: str(a.state),
    downloadUrl: str(a.browser_download_url),
    ...(typeof a.digest === "string" ? { digest: a.digest } : {}),
    ...(typeof a.download_count === "number" ? { downloadCount: a.download_count } : {}),
    ...(typeof a.updated_at === "string" ? { updatedAt: a.updated_at } : {}),
  };
}

function normalizeRelease(r: any): GithubRelease | null {
  if (typeof r !== "object" || r === null) return null;
  return {
    id: Number(r.id) || 0, tagName: str(r.tag_name), name: str(r.name), body: str(r.body),
    draft: r.draft === true, prerelease: r.prerelease === true,
    publishedAt: typeof r.published_at === "string" ? r.published_at : null,
    assets: Array.isArray(r.assets) ? (r.assets.map(normalizeAsset).filter(Boolean) as GithubAsset[]) : [],
  };
}

export async function fetchReleases(
  repo: { owner: string; repo: string },
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<GithubRelease[]> {
  const url = `https://api.github.com/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/releases?per_page=30`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "MATH1-update-api",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(url, { headers, signal: ctrl.signal });
  } catch (e: any) {
    if (e?.name === "AbortError") throw new ApiError(504, "GITHUB_TIMEOUT", "GitHub did not respond in time. This does NOT mean there is no update.");
    throw new ApiError(502, "GITHUB_UNAVAILABLE", "Could not reach GitHub. This does NOT mean there is no update.");
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")))) {
    const retry = res.headers.get("retry-after") ?? "60";
    throw new ApiError(503, "GITHUB_RATE_LIMITED", "GitHub rate limit reached. Try again later.", { "Retry-After": retry });
  }
  if (res.status === 404) throw new ApiError(502, "GITHUB_REPO_NOT_FOUND", "Configured repository was not found or is not accessible.");
  if (!res.ok) throw new ApiError(502, "GITHUB_UNAVAILABLE", "GitHub returned an error. This does NOT mean there is no update.");

  let data: unknown;
  try { data = await res.json(); } catch { throw new ApiError(502, "GITHUB_BAD_RESPONSE", "GitHub returned malformed data."); }
  if (!Array.isArray(data)) throw new ApiError(502, "GITHUB_BAD_RESPONSE", "GitHub returned unexpected data.");
  return data.map(normalizeRelease).filter(Boolean) as GithubRelease[];
}
