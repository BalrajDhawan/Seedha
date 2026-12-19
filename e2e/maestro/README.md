# Maestro flows (laptop phase — not run in the cloud)

Starter flows for the emulator matrix in `docs/qa/LAPTOP-LATER.md`. They need: an emulator (Android 13 and 15),
a development or preview build of the app (`dev.balraj.phoneagent`, or `dev.balraj.phoneagent.dev` for the
development variant — set `APP_ID`), the practice app (`dev.balraj.phoneagent.sandbox`), screen access switched on,
and a Gemini key saved in the app. Run: `maestro test -e APP_ID=dev.balraj.phoneagent e2e/maestro/`.

Selectors use the React Native `testID`s (Maestro matches them as `id`). These flows were written in the cloud
without an emulator, so expect to adjust waits and texts on the first laptop run.
