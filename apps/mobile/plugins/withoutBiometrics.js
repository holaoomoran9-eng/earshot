// expo-secure-store always declares Face ID usage. Earshot stores the device secret without
// biometric protection, so the Info.plist key is removed (Android biometric permissions are
// blocked in app.config.ts). An unused permission string invites App Review questions.
const { withInfoPlist } = require('expo/config-plugins');

module.exports = function withoutBiometrics(config) {
  return withInfoPlist(config, (cfg) => {
    delete cfg.modResults.NSFaceIDUsageDescription;
    return cfg;
  });
};
