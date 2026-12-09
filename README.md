# Earshot

See what people passing near you are listening to, only while sharing is on.
The build spec is [docs/SPEC.md](docs/SPEC.md); progress is in [docs/progress/](docs/progress/).

## Layout

- `packages/protocol`: constants, BLE payload codec, API schemas (shared)
- `apps/backend`: Fastify + PostgreSQL API
- `apps/mobile`: Expo app with two local native modules (`earshot-radio`, `earshot-now-playing`)

## Local setup

Requires Node 26 (LTS), pnpm, Docker, JDK 21 and the Android SDK; Xcode for iPhone builds.

```sh
cp .env.example apps/backend/.env   # then fill in the two keys: openssl rand -base64 32
pnpm run bootstrap                  # install, start PostgreSQL, migrate
pnpm run check                      # lint, types, tests, Android build + manifest check
pnpm run check:ios                  # on a Mac with Xcode
pnpm run dev                        # backend on :8080 (passthrough catalogue)
pnpm run android                    # development build on a connected phone
```
