# Vendored libraries

Third-party code served from this folder, because every page has `script-src 'self'` (no CDN).
Each file is copied unchanged from the package's npm tarball, whose `dist.integrity` was checked
against `npm view <package>@<version> dist.integrity` before extracting.

| File | Package | From the tarball | SHA-256 |
|---|---|---|---|
| `supabase-js-2.119.1.umd.js` | `@supabase/supabase-js` 2.119.1 | UMD build | `c1971fbbef3cbc78b8b4b690b36d53550d8835e149fd1f197b2eea462ca7e63c` |
| `three-0.180.0.module.min.js` | `three` 0.180.0 (MIT) | `build/three.module.min.js` | `e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6` |
| `three.core.min.js` | `three` 0.180.0 (MIT) | `build/three.core.min.js` | `61ba0df005b05991361d040d8ff670e1aadfd0ce7aeebd1fdb0725957a8957de` |

`three-0.180.0.tgz` integrity: `sha512-o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w==`.

`three.module.min.js` imports `./three.core.min.js`, so that file keeps its upstream name to leave the
module byte-identical. When three.js is upgraded, both files are replaced together.

Check a file: `sha256sum frontend/vendor/<file>`.
