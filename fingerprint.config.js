/* global __dirname */
/**
 * UPD-3: what counts as "native" for the runtime-version fingerprint (runtimeVersion policy `fingerprint` in
 * app.config.ts). An over-the-air update only reaches phones whose APK has the same fingerprint.
 *
 * Expo's defaults, plus two things that never change the APK: ordinary npm scripts (`lint`, `test`, …; ours
 * contain `expo run:android`, so Expo's own "skip unless it contains run" rule does not apply) and `.gitignore`.
 * Without this, adding an npm script would cut every installed phone off from over-the-air updates for no reason.
 *
 * Install and build hooks DO count (review M8-round1 MUST-2): EAS Build runs `preinstall`, `install`,
 * `postinstall`, `prepare`, `prepublish` and `eas-build-*` before prebuild and Gradle, so they can change native
 * code. Their text — and any repository file they name (e.g. `node scripts/patch.js`) — is added back below as
 * an extra fingerprint source. Adding or changing such a hook is a [native] change.
 * Limit (review M8-round2 SHOULD-2): only files a hook names DIRECTLY on its command line count. Files those
 * scripts load in turn (require / import / read) are NOT followed — name each such file in the hook command,
 * or tag a change to it [native] by hand.
 *
 * Still part of the fingerprint (= needs a new APK, commit tag [native]): native code (modules/seedha-agent),
 * native packages and their versions, config plugins (incl. src/brand.ts, which app.config.ts reads), the app
 * config (incl. `extra`, so preview and production builds have different runtime versions), icons and splash.
 * Kept in step with scripts/fingerprint.mjs and docs/RELEASE.md.
 */
const fs = require('fs');
const path = require('path');
const { SourceSkips } = require('expo/fingerprint');

const HOOK = /^(preinstall|install|postinstall|prepare|prepublish|prepublishOnly|eas-build-.+)$/;

/** The install / build hooks in package.json (name → command), sorted by name. */
function lifecycleHooks(root = __dirname) {
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts ?? {};
  return Object.fromEntries(Object.keys(scripts).filter((k) => HOOK.test(k)).sort().map((k) => [k, scripts[k]]));
}

/** Repository files a hook command names (only plain relative paths that exist inside the project). */
function hookFiles(hooks, root = __dirname) {
  const files = new Set();
  for (const cmd of Object.values(hooks)) {
    for (const token of String(cmd).split(/[\s;&|()'"=]+/)) {
      if (!token || token.startsWith('-') || path.isAbsolute(token) || token.includes('..')) continue;
      const p = path.join(root, token);
      if (fs.existsSync(p) && fs.statSync(p).isFile()) files.add(path.relative(root, p).split(path.sep).join('/'));
    }
  }
  return [...files].sort();
}

function extraSources(root = __dirname) {
  const hooks = lifecycleHooks(root);
  return [
    { type: 'contents', id: 'packageJson:lifecycleHooks', contents: JSON.stringify(hooks), reasons: ['lifecycleHooks'] },
    ...hookFiles(hooks, root).map((filePath) => ({ type: 'file', filePath, reasons: ['lifecycleHookFile'] })),
  ];
}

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
  extraSources: extraSources(),
};
// For tests.
module.exports._internal = { HOOK, lifecycleHooks, hookFiles, extraSources };
