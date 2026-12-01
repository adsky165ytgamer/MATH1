# MATH1 Architecture

```
Android app
   | HTTPS POST /api/v1/update/check
   v
Cloudflare Worker (src/index.ts)           route + method check
   v
routes/update.ts
   1. read body (size + JSON checks)
   2. utils/validation.ts                  validate request
   3. APPS config lookup                   appId -> GitHub owner/repo
   4. services/github.ts                   GitHub REST API (8s timeout, rate-limit aware)
   5. core/release-filter.ts               draft / block marker / APK / metadata / sha256
   6. core/compatibility-engine.ts         minSdk (hard), target policy (custom), compileSdk (info)
   7. core/channel-engine.ts               stable / beta / alpha
   8. core/version-engine.ts               versionCode ordering
   9. build JSON  ->  Response
```

## Policies (decided so it works now; change if you disagree)
- **Release metadata** lives in the release description:
  ```
  <!-- math1
  {"versionName":"3.1.0","versionCode":31,"vVersion":"1.6","minSdk":24,"compileSdk":35,"targetSdk":35,"sha256":"<64 hex>"}
  -->
  ```
  Optional: `"channel":"beta"`. `sha256` may be omitted if GitHub provides the asset digest.
- **Block marker:** exact text `<!-- math1:block -->` in the description. Nothing else blocks a release.
- **APK asset:** exactly one asset that is uploaded, non-empty, named `*.apk`, content type `application/vnd.android.package-archive` or `application/octet-stream`, with an https://github.com/ URL. Source zips never count.
- **Channels:** metadata `channel` wins; else non-prerelease = stable; prerelease = beta (alpha if tag contains "alpha"). Alpha is never offered.
- **Newer = higher versionCode.** vVersion is stored/validated only (ordering undefined until you approve a format).
- GitHub failure -> error response (502/503/504), never "no update".

## Open decisions for the owner
1. vVersion format and ordering rules.
2. Whether `GKEY` is a GitHub token (assumed: yes, optional, secret).
3. Real `APPS` mapping and any target SDK policy.
4. Whether to add APK signature verification (separate from GitHub auth).
