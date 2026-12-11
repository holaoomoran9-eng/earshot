# Earshot

Read docs/SPEC.md before any work. It is the source of truth.
Read docs/design/DESIGN.md before building any screen: the spec decides behaviour, the design decides appearance.

- Work one milestone at a time (SPEC section 12). Record progress in docs/progress/.
- `pnpm run check` must pass before every commit.
- Never commit secrets. Never add a location permission. Never return a device id to another device.
- Bluetooth and now-playing code is native (Kotlin and Swift). Do not move it into TypeScript.
- Tasks only a human can do are in SPEC section 14. Add them to docs/HUMAN_TODO.md and continue with what you can do.
