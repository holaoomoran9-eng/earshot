// Release replacement for `expo-router/_ctx` (see ./release.js). Same pattern as Expo Router 58's
// native _ctx files (every .js/.ts/.jsx/.tsx under app/ except +api, +html and +middleware), with
// the debug-only routes left out: app/diagnostics.tsx. Release bundles use sync imports, as
// Expo Router does without async routes. Arguments must be literals for Metro.
exports.ctx = require.context(
  '../app',
  true,
  /^(?:\.\/)(?!(?:(?:(?:.*\+api)|(?:\+html)|(?:\+middleware)))\.[tj]sx?$)(?!diagnostics(?:\.[a-z]+)?\.[tj]sx?$).*\.[tj]sx?$/,
  'sync',
);
