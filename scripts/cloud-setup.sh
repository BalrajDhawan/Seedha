#!/usr/bin/env bash
# Installs the Android SDK pieces needed to compile the native module and the
# sandbox practice app in a cloud session (no emulator, no system images).
#
# Run it from the repo checkout (it needs scripts/gradle/ next to it). Do NOT
# paste this file's contents into the environment's "Setup script" box; paste the
# short snippet from docs/HUMAN-TODO.md item 4, which runs this file from the repo.
# Safe to run more than once. Target: < 5 minutes.
#
# Versions match Expo SDK 58 / React Native 0.88
# (node_modules/react-native/gradle/libs.versions.toml: compileSdk 37,
#  buildTools 37.0.0, ndkVersion 27.1.12297006). Bump them together with the SDK.
#
# Optional environment variables:
#   ANDROID_HOME        install location (default /opt/android-sdk)
#   SEEDHA_SKIP_NDK=1   skip NDK + CMake (enough for Kotlin compile and the
#                       sandbox app, NOT enough for a full app assembleDebug)
set -euo pipefail

ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
CMDLINE_TOOLS_BUILD="17093898"
PLATFORMS=("platforms;android-37.0" "platforms;android-36")
BUILD_TOOLS=("build-tools;37.0.0" "build-tools;36.0.0")
NDK="ndk;27.1.12297006"
CMAKE="cmake;3.22.1"

log() { printf '[cloud-setup] %s\n' "$*"; }
start=$(date +%s)

if ! command -v java >/dev/null 2>&1; then
  log "Java is missing. Install a JDK 17+ first."; exit 1
fi

# The React Native Gradle plugin asks for a JDK 17 toolchain; Gradle cannot download
# one here (api.foojay.io is blocked), so install it from the OS packages.
if ! ls /usr/lib/jvm 2>/dev/null | grep -q -- '-17-'; then
  log "Installing JDK 17 (Gradle toolchain for React Native)…"
  if command -v apt-get >/dev/null 2>&1; then
    (apt-get install -y openjdk-17-jdk-headless >/dev/null 2>&1 || \
      (apt-get update >/dev/null 2>&1 && apt-get install -y openjdk-17-jdk-headless >/dev/null 2>&1)) || \
      log "Warning: could not install JDK 17; the app's Gradle build will fail."
  fi
fi

mkdir -p "$ANDROID_HOME/cmdline-tools"
SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$SDKMANAGER" ]; then
  log "Downloading Android command-line tools ($CMDLINE_TOOLS_BUILD)…"
  tmp="$(mktemp -d)"
  curl -fsSL -o "$tmp/cmdline-tools.zip" \
    "https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS_BUILD}_latest.zip"
  unzip -q "$tmp/cmdline-tools.zip" -d "$tmp"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest"
  mv "$tmp/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -rf "$tmp"
fi

log "Accepting licences…"
yes | "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --licenses >/dev/null 2>&1 || true

packages=("platform-tools" "${PLATFORMS[@]}" "${BUILD_TOOLS[@]}")
if [ "${SEEDHA_SKIP_NDK:-0}" != "1" ]; then
  packages+=("$NDK" "$CMAKE")
fi
log "Installing: ${packages[*]}"
"$SDKMANAGER" --sdk_root="$ANDROID_HOME" --install "${packages[@]}" >/dev/null

# Maven Central rate-limits the shared cloud egress (HTTP 429); use Google's mirror.
mkdir -p "$HOME/.gradle/init.d"
cp "$(dirname "$0")/gradle/maven-central-mirror.init.gradle" "$HOME/.gradle/init.d/" 2>/dev/null || \
  log "Note: scripts/gradle/maven-central-mirror.init.gradle not found next to this script; skipped."

# Make ANDROID_HOME visible to later shells in this session.
profile_line="export ANDROID_HOME=$ANDROID_HOME; export ANDROID_SDK_ROOT=$ANDROID_HOME; export PATH=\$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin"
for f in /etc/profile.d/android-sdk.sh "$HOME/.bashrc"; do
  if [ -w "$(dirname "$f")" ] && ! grep -qs "ANDROID_HOME=$ANDROID_HOME" "$f"; then
    echo "$profile_line" >> "$f"
  fi
done

log "Done in $(( $(date +%s) - start ))s. ANDROID_HOME=$ANDROID_HOME"
