# Cloudflare Turnstile labs, 2026-12-04

Probes behind the `[^lab-*]` footnotes in `knowledge/cloudflare/turnstile/`.

**Setup:** macOS 26.1, Node.js 24.22.1, curl 8.7.1. The scripted Cloudflare calls use Cloudflare's published **test** secrets (`1x…AA`, `2x…AA`, `3x…AA`), the published dummy token `XXXX.DUMMY.TOKEN.XXXX`, and one made-up secret; no real sitekey, secret or token appears here. The Node.js scripts ran against packages already installed in local projects, at the versions printed on the first line of each output file; to reproduce, install the same versions in an empty folder (`npm install @grpc/proto-loader@0.7.10 @grpc/grpc-js@1.14.5`, `npm install @nestjs/common@11.2.4 @nestjs/core@11.2.4 @nestjs/testing@11.2.4 reflect-metadata rxjs`) and run with `NODE_PATH` pointing at that folder's `node_modules`.

**Downloads:** none beyond the npm packages named above.

| File | What it is |
|---|---|
| `siteverify-test-keys.sh` | Eight `POST`s to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with test secrets: JSON and form bodies, pass/fail/spent secrets, a non-dummy token, an empty secret, no `response`, a made-up secret |
| `out-siteverify.txt` | Its output (re-run with the eighth call on 2026-12-04) |
| `old.proto`, `new.proto`, `proto-unknown-field.cjs` | A request object with two extra fields serialized with a `.proto` that lacks them (`old.proto`) and with one that has them (`new.proto`), each decoded with `new.proto`, through `@grpc/proto-loader` + `@grpc/grpc-js` |
| `out-proto.txt` | Its output |
| `nest-mixin-guard.cjs` | A parameterized guard built with `mixin()` from `@nestjs/common`: two calls compared, then a testing module compiled with a `@Global()` module that does or does not export the guard's dependency |
| `out-nest-mixin.txt` | Its output |
| `react-turnstile-defaults.sh` | Prints the version of an installed `@marsidev/react-turnstile` and the render-option fallbacks compiled into its `dist/index.js` |
| `out-react-turnstile-defaults.txt` | Its output for version 1.4.0 |

## Results

| Case | Result |
|---|---|
| Test secret `1x…AA` + dummy token, JSON body | `success: true`, `hostname: "example.com"`, `metadata.result_with_testing_key: true` |
| Same, form-encoded body | Same result: both body formats are accepted |
| Test secret `2x…AA` + dummy token | `success: false`, `error-codes: ["invalid-input-response"]` |
| Test secret `3x…AA` + dummy token | `success: false`, `error-codes: ["timeout-or-duplicate"]` |
| Test secret `1x…AA` + the string `not-a-real-token` | `success: true`: the always-pass test secret accepted a string that is not the dummy token |
| Empty secret | `missing-input-secret` |
| No `response` field | `missing-input-response` |
| Made-up secret `0x4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`, token `probe` | `invalid-input-secret` |
| Failed responses | Carry an extra `messages: []` field that the docs' response table does not list |
| Serialize with `old.proto`, decode with `new.proto` | `turnstileToken` and `clientIp` are `undefined`; `uploadToken` (known to both) survives |
| Serialize and decode with `new.proto` | Both fields arrive |
| `mixin()` called twice | Two different classes, each with a random 21-character name |
| `@Global()` module exports the guard's dependency | The module compiles |
| It does not export it | `Nest can't resolve dependencies of the <random name> (?)…` naming the missing argument and the module |
| `@marsidev/react-turnstile` 1.4.0 `dist/index.js` | `retry` falls back to `"auto"`, `retry-interval` to `8e3` (8000 ms), `refresh-expired` to `"auto"`, `refresh-timeout` to `"auto"` |

## Observations outside the scripts (2026-12-04)

Recorded here because they back claims in the docs; neither produced a saved output file.

**O1, secret of another widget (service logs).** A deployed service validated tokens from a widget in Non-interactive mode with the secret of a different widget (Invisible mode) of the same Cloudflare account. Its log showed `Token rejected: invalid-input-secret` for each of three submits (22:57:06, 22:57:13, 22:58:31 local time), while the page's widget showed "Success!". The same secret, posted by hand with the junk token `probe`, got `invalid-input-response`, so the secret itself was valid; a made-up secret gets `invalid-input-secret` (script above). Secret values are withheld.

**O2, Local Overrides after closing DevTools (manual browser run).** Chrome 158 on macOS, a Next.js page whose bundled sitekey was overridden with the always-fail test sitekey through Local Overrides. With the override active the widget failed, retried on its own and failed again. After closing DevTools, a normal reload (F5) still showed the failing widget; only a hard reload (Ctrl+F5, bypassing the cache) brought back the real sitekey. Why the normal reload kept the overridden file was not investigated.

