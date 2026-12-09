// Expo's default Metro config, plus the release rule of SPEC §9: release bundles contain neither
// the Diagnostics screen nor its test buttons (see metro/release.js).
const { getDefaultConfig } = require('expo/metro-config');
const { withoutDiagnostics } = require('./metro/release');

const config = getDefaultConfig(__dirname);
config.resolver.resolveRequest = withoutDiagnostics(config.resolver.resolveRequest);

module.exports = config;
