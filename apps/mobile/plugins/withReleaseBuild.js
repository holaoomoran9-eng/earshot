// Release build settings that the app config cannot express (SPEC §9 "Quality bar", §11).
//
// Always:
//   - Android: `android:usesCleartextTraffic="false"` on the main <application>. Debug builds keep
//     HTTP to the LAN backend because the generated debug manifests override it with
//     tools:replace; the release variant has no such override.
//   - Android: a `release` signing config read from environment variables at Gradle time
//     (EARSHOT_UPLOAD_STORE_FILE, EARSHOT_UPLOAD_STORE_PASSWORD, EARSHOT_UPLOAD_KEY_ALIAS,
//     EARSHOT_UPLOAD_KEY_PASSWORD). Without them the release build falls back to the debug key
//     and Gradle prints a warning: fine for local checks, refused by Google Play. EAS Build
//     replaces the signing config with the credentials it manages. No keystore is committed.
// Release mode only (EARSHOT_RELEASE=1, see app.config.ts):
//   - iPhone: no App Transport Security exception. The generated Info.plist allows local
//     networking for the development server; release builds drop NSAllowsLocalNetworking and
//     every NSAllowsArbitraryLoads* key, so only HTTPS is allowed.
const { withAndroidManifest, withAppBuildGradle, withInfoPlist } = require('expo/config-plugins');

const SIGNING_ENV = [
  'EARSHOT_UPLOAD_STORE_FILE',
  'EARSHOT_UPLOAD_STORE_PASSWORD',
  'EARSHOT_UPLOAD_KEY_ALIAS',
  'EARSHOT_UPLOAD_KEY_PASSWORD',
];
const MARK = '// earshot: release signing (plugins/withReleaseBuild.js)';

const RELEASE_SIGNING_CONFIG = `
        ${MARK}
        release {
            def storePath = System.getenv('EARSHOT_UPLOAD_STORE_FILE')
            if (storePath) {
                storeFile file(storePath)
                storePassword System.getenv('EARSHOT_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('EARSHOT_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('EARSHOT_UPLOAD_KEY_PASSWORD')
            }
        }`;

const RELEASE_SIGNING_CHOICE = `${MARK}
            if (System.getenv('EARSHOT_UPLOAD_STORE_FILE')) {
                signingConfig signingConfigs.release
            } else {
                if (gradle.startParameter.taskNames.any { it.toLowerCase().contains('release') })
                    logger.warn('Earshot: EARSHOT_UPLOAD_STORE_FILE is not set; the release build is signed with the DEBUG key and cannot be uploaded to Google Play.')
                signingConfig signingConfigs.debug
            }`;

/** Adds the env-driven release signing config to the generated app/build.gradle. */
function addReleaseSigning(gradle) {
  if (gradle.includes(MARK)) return gradle;
  const signingAnchor = /signingConfigs\s*\{\n/;
  const releaseAnchor =
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!signingAnchor.test(gradle) || !releaseAnchor.test(gradle)) {
    throw new Error(
      'withReleaseBuild: app/build.gradle no longer has the expected signingConfigs and release ' +
        'buildType; update plugins/withReleaseBuild.js for the new Expo template.',
    );
  }
  return gradle
    .replace(signingAnchor, (m) => `${m}${RELEASE_SIGNING_CONFIG.slice(1)}\n`)
    .replace(releaseAnchor, (_, head) => `${head}${RELEASE_SIGNING_CHOICE}`);
}

const ATS_RELAXATIONS = [
  'NSAllowsArbitraryLoads',
  'NSAllowsArbitraryLoadsForMedia',
  'NSAllowsArbitraryLoadsInWebContent',
  'NSAllowsLocalNetworking',
  'NSExceptionDomains',
];

/** Removes every App Transport Security relaxation from an Info.plist object. */
function stripAts(plist) {
  const ats = plist.NSAppTransportSecurity;
  if (!ats) return plist;
  for (const key of ATS_RELAXATIONS) delete ats[key];
  if (Object.keys(ats).length === 0) delete plist.NSAppTransportSecurity;
  return plist;
}

module.exports = function withReleaseBuild(config, { release = false } = {}) {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) throw new Error('withReleaseBuild: no <application> in AndroidManifest.xml');
    app.$['android:usesCleartextTraffic'] = 'false';
    return cfg;
  });
  config = withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy')
      throw new Error('withReleaseBuild: expected a Groovy app/build.gradle');
    cfg.modResults.contents = addReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
  if (release) {
    config = withInfoPlist(config, (cfg) => {
      stripAts(cfg.modResults);
      return cfg;
    });
  }
  return config;
};
module.exports.addReleaseSigning = addReleaseSigning;
module.exports.stripAts = stripAts;
module.exports.SIGNING_ENV = SIGNING_ENV;
