# MATH1 — Android update-check API

MATH1 is a TypeScript API that tells an Android app whether a newer compatible APK is available in a configured GitHub repository’s Releases. It runs as a Cloudflare Worker. It checks release metadata and APK assets; it does **not** build, host, install, or sign APKs.

## At a glance

- `GET /health` — Worker liveness check.
- `POST /api/v1/update/check` — check stable updates and, only when requested, beta updates.
- `openapi.json` — OpenAPI 3.1 contract for both routes.
- `docs/architecture.md` — request pipeline, release rules, and design decisions.

MATH1 reads an `appId` → GitHub repository mapping from the Worker’s `APPS` variable. It fetches up to 30 releases from GitHub, validates the release metadata and APK asset, checks Android SDK compatibility, then selects the highest eligible `versionCode` that is strictly greater than the caller’s current `versionCode`. A GitHub failure is returned as an error; it is never disguised as “no update.”

```mermaid
flowchart LR
  A[Android app] -->|HTTPS JSON| W[Cloudflare Worker]
  W --> V[Validate request]
  V --> C[Resolve appId in APPS]
  C --> G[Read up to 30 GitHub Releases]
  G --> F[Filter APK, metadata, digest, channel]
  F --> K[Check SDK compatibility]
  K --> R[Return newest higher versionCode]
```

## Requirements

- Node.js `22.6.0` or newer and npm.
- A Cloudflare account with Workers enabled and a `workers.dev` subdomain.
- A GitHub repository containing the app’s APK releases. For private repositories, a GitHub token with read access is required.

## Run locally

```bash
git clone https://github.com/adsky165ytgamer/MATH1.git
cd MATH1
npm ci
npm test
npm run typecheck
npm run dev
```

The local Worker normally listens at `http://localhost:8787`. The default `APPS` value is a placeholder; replace it before checking a real app.

```bash
curl -i http://localhost:8787/health
```

Expected body:

```json
{"status":"ok","api":"MATH1","apiVersion":"1.0"}
```

## Configure the app registry

Edit the `APPS` value in [`wrangler.jsonc`](./wrangler.jsonc). It is a JSON string keyed by the `appId` clients send. Each entry requires a GitHub `owner` and `repo`; an optional `targetSdkPolicy` can constrain releases by target SDK.

```jsonc
"vars": {
  "APPS": "{\"yourstudy\":{\"owner\":\"YOUR_GITHUB_OWNER\",\"repo\":\"YOUR_ANDROID_APP_REPO\",\"targetSdkPolicy\":{\"min\":30,\"max\":36}}}",
  "DEBUG": "false"
}
```

App IDs must be 1–64 lowercase letters, digits, `_`, or `-`, beginning with a letter or digit. Keep `DEBUG` set to `false` in normal deployments. If enabled, error responses can include rejected release tags and diagnostic reasons in `debug.rejected`.

`APPS` is configuration, not a secret. Never put a GitHub token in `APPS`, source code, or committed configuration. The API source repository’s own GitHub release is for distributing MATH1; the APK releases checked by the endpoint belong in the separate app repository configured here.

## GitHub access token

`GKEY` is optional for a public app repository, but recommended to avoid relying on GitHub’s unauthenticated API rate limit. It is required for private repositories. Use a fine-grained GitHub token limited to the relevant repository with **Contents: read** permission.

Set it as a Cloudflare secret (Wrangler prompts for the value):

```bash
npx wrangler secret put GKEY
```

Do not commit the token, add it to `wrangler.jsonc`, place it in release descriptions, or send it from the Android client. MATH1 uses it as a bearer credential only when calling `api.github.com`.

## Deploy to Cloudflare Workers

From the project root, authenticate Wrangler if needed, then deploy:

```bash
npx wrangler whoami
npm run deploy
```

The configuration in `wrangler.jsonc` deploys `src/index.ts` as Worker `math1`, enables the `workers.dev` endpoint, and enables observability. No paid Workers upgrade is required for this project’s configured architecture, although normal account, request, CPU, and GitHub API limits still apply.

After deployment, verify the health route and use the resulting URL in the Android app:

```bash
curl -i https://math1.<your-workers-subdomain>.workers.dev/health
```

Change `APPS` or `DEBUG` in `wrangler.jsonc` and redeploy to apply configuration changes. Manage `GKEY` separately with `wrangler secret put GKEY` or Cloudflare’s Worker Settings → Variables and Secrets. Do not put secret values in the repository.

## Check for an update

The endpoint accepts JSON only and limits the request body to 4 KiB. `channel` is optional and defaults to `stable`.

```bash
curl -i https://math1.<your-workers-subdomain>.workers.dev/api/v1/update/check \
  -H 'Content-Type: application/json' \
  -d '{
    "appId": "yourstudy",
    "currentVersion": {
      "versionName": "3.0.0",
      "versionCode": 30,
      "vVersion": "1.5"
    },
    "device": { "sdk": 34 },
    "channel": "stable"
  }'
```

### Request fields

| Field | Required | Rules |
| --- | --- | --- |
| `appId` | Yes | 1–64 lowercase letters/digits/`_`/`-`, beginning with a letter or digit; must exist in `APPS`. |
| `currentVersion.versionName` | Yes | Non-empty string, maximum 64 characters. |
| `currentVersion.versionCode` | Yes | Non-negative integer. This alone determines whether a candidate is newer. |
| `currentVersion.vVersion` | No | Safe token up to 32 characters; validated and echoed, but not used for ordering. |
| `device.sdk` | Yes | Integer from 1 through 100; normally `Build.VERSION.SDK_INT`. |
| `channel` | No | `stable` or `beta`; defaults to `stable`. Beta is explicit opt-in. |

### Success response

Both `stable` and `beta` objects are always returned. Stable requests never receive a beta candidate. Beta requests may receive both stable and beta candidates. When no update is available for a section, it is `{ "updateAvailable": false }` and candidate fields are omitted.

```json
{
  "success": true,
  "api": "MATH1",
  "apiVersion": "1.0",
  "appId": "yourstudy",
  "currentVersion": { "versionName": "3.0.0", "versionCode": 30, "vVersion": "1.5" },
  "requestedChannel": "stable",
  "stable": {
    "updateAvailable": true,
    "versionName": "3.1.0",
    "versionCode": 31,
    "vVersion": "1.6",
    "releaseNotes": "Performance improvements",
    "downloadUrl": "https://github.com/OWNER/REPO/releases/download/v3.1.0/app.apk",
    "sha256": "<64-character-hex-sha256>",
    "sizeBytes": 12345678,
    "publishedAt": "2026-11-01T00:00:00Z"
  },
  "beta": { "updateAvailable": false }
}
```

`publishedAt` can be `null` if GitHub has no publication timestamp. MATH1 returns the APK’s GitHub download URL and SHA-256 digest; it does not download or install the APK. The client should download over HTTPS, verify the file’s SHA-256 against the response, and then offer it to Android’s package installer. Android’s signing and user-confirmation rules still apply.

### Android client example (Kotlin + OkHttp)

Run network requests on a background dispatcher, not Android’s main thread. Add OkHttp through your app’s Gradle configuration and include the indicated extension imports.

```kotlin
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.OkHttpClient
import org.json.JSONObject

val json = """
  {
    "appId": "yourstudy",
    "currentVersion": { "versionName": "3.0.0", "versionCode": 30 },
    "device": { "sdk": ${android.os.Build.VERSION.SDK_INT} },
    "channel": "stable"
  }
""".trimIndent()

val request = Request.Builder()
  .url("https://math1.<your-workers-subdomain>.workers.dev/api/v1/update/check")
  .post(json.toRequestBody("application/json; charset=utf-8".toMediaType()))
  .build()

OkHttpClient().newCall(request).execute().use { response ->
  if (!response.isSuccessful) {
    // A failed check is not the same as “no update”.
    error("MATH1 check failed: HTTP ${response.code}")
  }
  val result = JSONObject(requireNotNull(response.body).string())
  val stable = result.getJSONObject("stable")
  if (stable.getBoolean("updateAvailable")) {
    val apkUrl = stable.getString("downloadUrl")
    val expectedSha256 = stable.getString("sha256")
    // Download, verify SHA-256, then offer the APK to Android's installer.
  }
}
```

Never embed `GKEY` in the Android app. It is a server-side secret.

## Publish an APK release for an app

In the **app repository** configured for the relevant `appId`, create a GitHub Release and attach exactly one valid APK asset. Other non-APK assets are allowed, but more than one valid APK makes that release ambiguous and ineligible. The APK must be uploaded, non-empty, named with the `.apk` extension, use content type `application/vnd.android.package-archive` or `application/octet-stream`, and have a GitHub HTTPS download URL.

Include a metadata block in the release description. Human-readable release notes may appear before it:

```markdown
<!-- math1
{
  "versionName": "3.1.0",
  "versionCode": 31,
  "vVersion": "1.6",
  "minSdk": 24,
  "compileSdk": 35,
  "targetSdk": 35,
  "channel": "stable",
  "sha256": "<64-character-hex-sha256>"
}
-->
```

Required metadata: non-empty `versionName` (up to 64 characters), positive integer `versionCode`, and positive integer `minSdk`. Optional fields are `vVersion`, `compileSdk`, `targetSdk`, `channel`, and `sha256`. `vVersion` is a safe token, up to 32 characters, but MATH1 does not order by it. `channel`, when provided, must be `stable`, `beta`, or `alpha`.

For reliable integrity checking, include the APK’s actual SHA-256 as 64 hexadecimal characters. If metadata omits it, MATH1 uses a valid GitHub asset digest when GitHub provides one. A mismatch between the two hashes rejects the release; if neither is valid, it is rejected as missing a digest. MATH1 does not independently calculate the hash or verify the APK signature.

Channel rules:

- Metadata `channel` takes precedence. Otherwise, a non-prerelease is `stable`; a prerelease is `beta`, except a tag containing `alpha` (case-insensitive), which is `alpha`.
- Stable clients receive stable candidates only. Beta is opt-in; beta clients may receive stable and beta candidates.
- Alpha releases are never offered.
- The highest eligible `versionCode` is selected. Equal or lower codes are not newer; `vVersion` is not an ordering value.

To exclude a release, place the exact marker `<!-- math1:block -->` anywhere in its description. Draft releases, releases without valid metadata, and releases without exactly one valid APK are also excluded. Only the newest 30 GitHub releases are examined.

## Errors and client behavior

Errors use JSON with `success: false`, `api`, `apiVersion`, and an `error` object containing `code` and `message`.

| HTTP | Typical code | Meaning / action |
| --- | --- | --- |
| `400` | `INVALID_REQUEST`, `INVALID_JSON` | Fix the body or request field values. |
| `404` | `UNKNOWN_APP`, `NOT_FOUND` | Register the `appId` in `APPS` or correct the route. |
| `405` | `METHOD_NOT_ALLOWED` | Use `GET` for `/health` and `POST` for the update route. |
| `413` | `BODY_TOO_LARGE` | Request body exceeds 4 KiB. |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Send `Content-Type: application/json`. |
| `500` | `SERVER_MISCONFIGURED`, `INTERNAL_ERROR` | Check Worker configuration or logs. |
| `502` | `GITHUB_UNAVAILABLE`, `GITHUB_REPO_NOT_FOUND`, `GITHUB_BAD_RESPONSE` | Check repository settings, token access, or GitHub availability. |
| `503` | `GITHUB_RATE_LIMITED` | Back off; `Retry-After` is included when available. |
| `504` | `GITHUB_TIMEOUT` | GitHub did not respond within the 8-second timeout. |

Clients must not interpret an upstream GitHub error as “no update.” Use backoff for transient `502`, `503`, and `504` responses. A `404` from GitHub is surfaced as `502 GITHUB_REPO_NOT_FOUND`, since the repository may be private or inaccessible to the token.

## Development, tests, and CI

```bash
npm ci
npm test          # 22 tests; mocked GitHub responses, no Cloudflare credentials needed
npm run typecheck # TypeScript check
npm run dev       # Local Worker via Wrangler
npm run deploy    # Deploy via Wrangler
```

Tests cover input validation, stable/beta/alpha behavior, APK and metadata filtering, digest rules, version ordering, Android SDK compatibility, mocked GitHub failures and rate limits, and complete request flows. GitHub Actions runs the tests and typecheck on pushes and pull requests.

## Source layout

```text
src/
  core/          release, channel, compatibility, and version policies
  routes/        update-check handler
  services/      GitHub Releases API client
  types/         Worker environment and API data types
  utils/         request validation, errors, and JSON responses
tests/           Node built-in test-runner cases
openapi.json     OpenAPI 3.1 contract
docs/            architecture and implementation notes
wrangler.jsonc   Cloudflare Worker configuration
```

## Security and known limitations

- Never commit `GKEY`; store it as a Worker secret. `APPS` is plain configuration and should contain no credentials.
- The endpoint has no built-in per-client rate limiter. Configure Cloudflare rate limiting if needed; check availability for your plan.
- Only the newest 30 GitHub releases are examined; GitHub availability and rate limits apply.
- `minSdk` is a hard compatibility rule. `compileSdk` is informational. A `targetSdkPolicy` is a MATH1 policy, not Android’s package-manager compatibility rule; when a policy is set, releases without `targetSdk` are not offered.
- MATH1 does not inspect APK contents, verify signatures, calculate hashes by downloading assets, or install updates.
- Android remains responsible for APK signature checks and installation permission/user confirmation.

## API specification and releases

See [`openapi.json`](./openapi.json) for the full API schema and examples. The [GitHub Releases page](https://github.com/adsky165ytgamer/MATH1/releases) contains tagged MATH1 source releases and source archives.
