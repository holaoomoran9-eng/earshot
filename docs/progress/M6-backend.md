# M6. Launch hardening: backend part

Branch: `m6-backend`, from `m5-catalogue-app` (23d1eed). Covers the two backend items of SPEC §12
M6: device attestation on registration behind a flag, and the load-test script. The docs, the
release build configuration and the README are done on other branches.

## Plan

1. Protocol: an optional `attestation` field on the `POST /v1/devices` request, so current clients
   still validate; regenerate `apps/backend/openapi.json`.
2. Config: `ATTESTATION_REQUIRED` (`true`/`false`, default `false`) and the verifier variables,
   validated in `config.ts`; refuse to start with the flag on and no verifier configuration.
3. An `AttestationVerifier` interface, a per-platform dispatcher, and the two real verifiers (Play
   Integrity, App Attest) built from env, never called from tests or CI (SPEC §13).
4. Registration: with the flag on, reject a missing, invalid or reused attestation.
5. Tests with a fake verifier; offline tests of the real verifiers (fake `fetch`, test CA).
6. `apps/backend/tools/loadtest.ts` and `pnpm run loadtest`; run it against `pnpm run dev` and
   record the numbers.

## Results (2026-12-09)

### Built

- `packages/protocol/src/api.ts`: `Attestation` = `{ kind: 'play_integrity' | 'app_attest', token,
keyId? }` (token ≤ 16 KiB, keyId ≤ 256), optional on `RegisterRequest`; `attestationRequestData
(platform, appVersion)` = `earshot-register-v1:<platform>:<appVersion>`, the text an attestation
  is bound to. The `registerDevice` example is unchanged (the field is optional).
- `apps/backend/src/config.ts`: `ATTESTATION_REQUIRED`, `PLAY_INTEGRITY_PACKAGE_NAME`,
  `PLAY_INTEGRITY_SERVICE_ACCOUNT` (base64 of the service-account JSON key),
  `APP_ATTEST_APP_ID` (`<Team ID>.<bundle id>`), `APP_ATTEST_ENVIRONMENT` (`production` default,
  or `development`). With the flag on, the three first ones are required, the key must decode to
  JSON with `client_email` and `private_key`, and the App ID must have the right form. Errors name
  the variable, never its value.
- `src/services/attestation.ts`: `AttestationVerifier.verify(platform, attestation, requestData) →
'ok' | 'invalid'` (throws only when the check could not be made); `PlatformAttestationVerifier`
  (Android → Play Integrity, iPhone → App Attest, a kind on the wrong platform → `invalid`);
  `attestationVerifierFor(config)`; `attestationUseKey`.
- `src/services/playIntegrity.ts`: `PlayIntegrityVerifier`. Service-account JWT → OAuth access
  token (cached), then `POST https://playintegrity.googleapis.com/v1/<package>:decodeIntegrityToken`.
  Accepts only: request package and app package = ours, `PLAY_RECOGNIZED`,
  `MEETS_DEVICE_INTEGRITY`, `requestHash` = hex SHA-256 of the request data, token at most 10 min
  old. Google's 400 → `invalid`; other failures throw. Injectable `fetch` and `Clock`.
- `src/services/appAttest.ts`: `AppAttestVerifier`, no network. Decodes the CBOR attestation
  object, checks the `x5c` chain up to the Apple App Attestation Root CA (embedded, SHA-256
  fingerprint in the source) and validity at the clock's time, the nonce extension
  (1.2.840.113635.100.8.2) = SHA-256(authData ‖ SHA-256(request data)), SHA-256 of the leaf public
  key = `keyId` = credential id, RP id hash = SHA-256(App ID), counter 0, AAGUID of the configured
  environment. Minimal CBOR and DER readers, with tests.
- `src/routes/api.ts`: with the flag on, `POST /v1/devices` counts the IP rate limit first, then
  requires and verifies the attestation, then stores a keyed hash of it in `dedupe_keys` (30 days)
  in the same transaction as the device row; a second use is rejected. With the flag off the field
  is ignored and no verifier is built or called.
- `src/app.ts`: `AppContext.attestation` (null when the flag is off), `AppDeps.attestation` for tests.
- `test/fixtures/appattest/`: a test root CA and an attestation object shaped like Apple's, made by
  `generate.ts` with the openssl CLI (run once; tests only read the output).
- `apps/backend/tools/loadtest.ts`, `pnpm run loadtest` (root) → `pnpm --filter @earshot/backend
loadtest`. Options `--url`, `--rps` (50), `--duration` (60), `--publishers` (100), `--sightings`
  (1). Node built-ins only (`fetch`, `performance`, `node:util` `parseArgs`).
- `openapi.json` regenerated (the new optional field).

### Interpretations (no spec change)

- **401, not 400.** A registration without a valid attestation is rejected with `unauthorized`
  (401) and the message "Device attestation missing or invalid". The request is well formed; what
  is missing is proof that it comes from a genuine app on a genuine device, which is an
  authentication failure. 400 stays for client bugs (a malformed `attestation` object is still
  `invalid_request`, whatever the flag). Missing, invalid, wrong-platform and reused attestations
  get the same answer so a client cannot probe which check failed.
- **Provider down → 500.** If Google cannot be reached the verifier throws and registration fails
  closed with `server_error`; nothing is stored.
- **Binding without a challenge endpoint.** A server-issued challenge would need a twelfth endpoint
  (SPEC §7 lists eleven), so the attestation is bound to `attestationRequestData(platform,
appVersion)` and made single-use instead: each Play Integrity token, and each App Attest key,
  registers one install (keyed hash in `dedupe_keys`, 30 days). Play Integrity tokens must also be
  at most 10 minutes old. The app must therefore generate a new App Attest key for every
  registration (including after "Delete my data").
- **Both platforms required.** With the flag on, the server refuses to start unless both verifiers
  are configured, since both platforms register.
- **Flag off ignores the field.** An attestation sent while the flag is off is not verified, so a
  client can start sending it before the flag is turned on.
- **No receipt or risk metric.** The App Attest receipt is not exchanged with Apple, and Play
  Integrity's licensing verdict is not required (internal-testing installs are not licensed).
- **Load test seeds devices in the database.** Registration is limited to 10 per hour per IP
  (SPEC §7), and a load test from one machine needs ~130 devices, so the script inserts devices
  into the database named by `DATABASE_URL` with secrets made and hashed exactly as the endpoint
  does, then uses the API for everything else and deletes the devices through `DELETE
/v1/devices/me` at the end. Resolve calls are spread over enough observers that none uses more
  than 90% of its hourly limits (120 calls, 600 sightings), so every answer is 200.
- **Workload.** One sighting per call by default; each observer sees each publisher's current token
  once before repeating, so most results are `ok` (encounter reference, reach and dedupe writes:
  the most expensive path) and the rest `duplicate`. The rate is open loop: a slow answer does not
  delay the next request.

### Checks

| Check                                                                            | Result | How verified                                                                                                                                                    |
| -------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Flag off: registration works without attestation; a sent attestation is ignored  | Pass   | `test/attestation.test.ts` (fake verifier records no call)                                                                                                      |
| Flag on: missing attestation rejected                                            | Pass   | `test/attestation.test.ts`: 401 `unauthorized`, no device row                                                                                                   |
| Flag on: invalid attestation rejected                                            | Pass   | `test/attestation.test.ts`: forged token, wrong platform kind, reused token, reused App Attest key → 401                                                        |
| Flag on: valid attestation accepted                                              | Pass   | `test/attestation.test.ts`: 201, verifier called with platform and `attestationRequestData`                                                                     |
| Server refuses to start with the flag on and no verifier configuration           | Pass   | `test/config.test.ts` (each missing variable named; bad key and App ID refused) and `test/attestation.test.ts` (`buildApp` throws)                              |
| Real verifiers make no live call in tests                                        | Pass   | `test/attestationVerifiers.test.ts`: Play Integrity with a fake `fetch` (accept, 400, 503, five rejection rules); App Attest with a test CA (accept, 7 rejects) |
| Backend tests                                                                    | Pass   | 14 files, 243 tests                                                                                                                                             |
| Load test: p95 < 200 ms at 50 requests per second (SPEC §3)                      | Pass   | See below                                                                                                                                                       |
| `pnpm run check`                                                                 | Pass   | See below                                                                                                                                                       |
| Human: attestation with a real Play Integrity token and a real App Attest object | Open   | Needs the Google Cloud project, the Apple capability and phones; see the human tasks in the final report                                                        |

### Load test (2026-12-09)

`pnpm run dev`-equivalent backend (passthrough mode, development logging to a file) on port 8091,
`pnpm run loadtest --url http://localhost:8091`. Machine: Apple M4, 10 threads, 16 GB, Node
v26.15.0, PostgreSQL 18 in Docker. The machine was also running another agent's Android build
during these runs (load average about 23), so the numbers are pessimistic.

| Run                           | Duration | Requests | Rate achieved | p50     | p95      | p99      | max      | Errors | Results                    |
| ----------------------------- | -------- | -------- | ------------- | ------- | -------- | -------- | -------- | ------ | -------------------------- |
| Default: 1 sighting per call  | 60 s     | 3,000    | 50.0/s        | 8.9 ms  | 33.7 ms  | 122.8 ms | 374.1 ms | 0      | 2,800 ok, 200 duplicate    |
| Heavier: 5 sightings per call | 60 s     | 3,000    | 50.0/s        | 19.6 ms | 178.8 ms | 714.4 ms | 987.1 ms | 0      | 2,800 ok, 12,200 duplicate |

The target (p95 under 200 ms at 50 requests per second) is met. Resolve handles the sightings of
one call one after the other with several queries each, on a pool of 10 connections, so latency
grows with sightings per call; the tail of the 5-sighting run is the first thing to look at if the
target is ever missed (batch the per-sighting queries, or raise the pool size).

### `pnpm run check`

Pass on 2026-12-09 (exit 0): lint, format, typecheck, protocol tests (35), backend tests (243 in
14 files), app Jest tests (114 in 10 suites), script tests, Android native unit tests, Android
debug build (9 min 32 s on the loaded machine) and the manifest check (12 permissions, no
location).
