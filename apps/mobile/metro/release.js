// Keeps the Diagnostics screen and its test buttons out of release bundles (SPEC §9 "Quality
// bar"). Used by ../metro.config.js; tested by scripts/test/release.test.mjs.
//
// In a non-dev bundle (`expo export`, `expo export:embed` from Gradle and Xcode release builds,
// EAS Build):
//   1. `expo-router/_ctx`, the require.context of app/ that Expo Router builds its routes from,
//      resolves to ./router-ctx.js instead. Its pattern is Expo Router's own minus the debug-only
//      routes, so app/diagnostics.tsx is neither registered as a route nor bundled.
//   2. Any import that resolves into a debug-only file (the route, src/diagnostics/) fails the
//      bundle with an error naming the importer, so nothing can pull them back in by accident.
// Development bundles are untouched.
const path = require('node:path');

const MOBILE = path.resolve(__dirname, '..');
const RELEASE_ROUTER_CTX = path.join(__dirname, 'router-ctx.js');

/** Files and folders that exist only for debug builds. */
const DEBUG_ONLY = [
  path.join(MOBILE, 'app', 'diagnostics.tsx'),
  path.join(MOBILE, 'src', 'diagnostics') + path.sep,
];

function isDebugOnly(filePath) {
  return DEBUG_ONLY.some((p) => (p.endsWith(path.sep) ? filePath.startsWith(p) : filePath === p));
}

/**
 * Wraps a Metro `resolveRequest`. `upstream` is the resolver already configured, if any;
 * otherwise Metro's default (`context.resolveRequest`) is used.
 */
function withoutDiagnostics(upstream) {
  return function resolveRequest(context, moduleName, platform) {
    const resolve = upstream ?? context.resolveRequest;
    if (context.dev) return resolve(context, moduleName, platform);
    if (moduleName === 'expo-router/_ctx') {
      return { type: 'sourceFile', filePath: RELEASE_ROUTER_CTX };
    }
    const result = resolve(context, moduleName, platform);
    if (result && result.type === 'sourceFile' && isDebugOnly(result.filePath)) {
      throw new Error(
        `Release bundle: ${path.relative(MOBILE, result.filePath)} is debug-only (Diagnostics, ` +
          `SPEC §9) but is imported by ${path.relative(MOBILE, context.originModulePath)}. ` +
          'Reach debug-only code through app/diagnostics.tsx only.',
      );
    }
    return result;
  };
}

module.exports = { withoutDiagnostics, isDebugOnly, RELEASE_ROUTER_CTX, DEBUG_ONLY };
