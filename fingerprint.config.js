/**
 * UPD-3: what counts as "native" for the runtime-version fingerprint (runtimeVersion policy `fingerprint` in
 * app.config.ts). An over-the-air update only reaches phones whose APK has the same fingerprint.
 *
 * Expo's defaults, plus two files that never change the APK: the package.json `scripts` section (our
 * scripts contain `expo run:android`, so the default skip does not apply) and `.gitignore`. Without these,
 * adding an npm script would cut every installed phone off from over-the-air updates for no reason.
 *
 * Still part of the fingerprint (= needs a new APK, commit tag [native]): native code (modules/seedha-agent),
 * native packages and their versions, config plugins (incl. src/brand.ts, which app.config.ts reads), the app
 * config (incl. `extra`, so preview and production builds have different runtime versions), icons and splash.
 * Kept in step with scripts/fingerprint.mjs and docs/RELEASE.md.
 */
const { SourceSkips } = require('expo/fingerprint');

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips:
    SourceSkips.ExpoConfigVersions |
    SourceSkips.ExpoConfigRuntimeVersionIfString |
    SourceSkips.EasJson |
    SourceSkips.Easignore |
    SourceSkips.AutolinkingConfigPaths |
    SourceSkips.PackageJsonScriptsAll |
    SourceSkips.GitIgnore,
};
