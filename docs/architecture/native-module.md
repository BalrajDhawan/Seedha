# Native module (`modules/seedha-agent`)

**In short:** A small Kotlin module that lets the app see and act on other apps through Android's Accessibility service. It only offers generic primitives (read screen, tap, type, scroll, back, home, open app, open a link or intent, wait); every decision is made in TypeScript so it can be updated over the air. It also runs the "task running" notification, the floating STOP pill (which can also show Confirm / Cancel), the "task finished" notification, and keeps the last 20 screens for debug reports. Any change here needs a new APK.

## Pieces (package `dev.balraj.phoneagent.core`)
| Class | Job |
|---|---|
| `AgentAccessibilityService` | Reads the active window, converts it to `RawNode`s, compacts it, remembers which node each index points to (per snapshot id `sid`), performs actions. Tap = `ACTION_CLICK` on the node or nearest clickable parent, fallback to a gesture tap at its centre. Type = `ACTION_SET_TEXT` (refused on password fields by `ActionGuard`). |
| `ScreenCompactor` (pure Kotlin) | Builds the compact screen JSON (below). Unit-tested on the JVM. |
| `IntentGuard` (pure, M4) | AGT-6: the only intents quick actions may start. `VIEW` (`https`, `geo`, `google.navigation`), `DIAL` (`tel`), `SENDTO` (`smsto`, `sms`, `mailto`), `SET_ALARM`, `SET_TIMER` (no URI); a fixed list of extras with checked types (e.g. hour 0–23, timer 1–86,400 s, text length caps); package names checked; fallback (e.g. browser) checked the same way, at most 2 deep. Never `CALL`, `SEND`/share, `upi:`, `intent:`, `file:`, `content:`, plain `http:`. JVM-tested (`IntentGuardTest`). `AgentAccessibilityService.openIntent` starts the plan with `FLAG_ACTIVITY_NEW_TASK`, trying the fallback if no app can open it. |
| `ActionGuard` (pure) | Native safety checks before actions. M0: never type into password fields (SAFE-4 groundwork). M5 adds send/call/delete, payment, recipient, blocked apps. |
| `StopPill` | `TYPE_ACCESSIBILITY_OVERLAY` window (no "draw over other apps" permission) with status text + STOP. STOP calls `AgentRuntime.requestStop()`: sets the flag, wakes any `sleep`/`waitForChange` at once, answers a pending confirmation with "cancel", and emits `onStop` (JS then aborts the in-flight AI call). M4: `showConfirmation(text)` adds the question with **Cancel** / **Confirm** under the pill (SAFE-1 groundwork); the answer goes to `AgentRuntime.pendingConfirmation`. |
| `StopSignal` (pure) | STOP flag + a signal that wakes sleeping coroutines; `sleep(ms)` returns false when woken by STOP. JVM-tested (STOP wakes a 10 s sleep in well under 1 s). |
| `AgentForegroundService` | Foreground service, type `specialUse`, notification channel `agent_task`, monochrome status-bar icon (`res/drawable/phone_agent_notification.xml`), "Stop" action (`StopReceiver`), partial wake lock capped at 10 min. Keeps the process alive while a task runs (AGT-3). Notification updates are ignored once the task stopped, so a late update cannot leave an orphan notification. M4: `notifyResult(title, text)` posts the task's result on a separate channel `agent_result` (normal importance, dismissable, opens the app) — AGT-7. |
| `NativeLoopTest` + `LoopSurvivalTracker` | AGT-9 option A: a dummy loop in Kotlin that reads the screen every 2 s for 3 min and saves the result in SharedPreferences. |
| `ScreenRecorder` | In-memory ring buffer of the last 20 screens read (for debug reports). Never written to disk. **Off by default**; JS turns it on (`setRecordingEnabled`) only in development/preview builds, so release builds keep no screen text in memory. |
| `permissions/PermissionProbe` | ONB-2: reads the real permission state (Accessibility enabled in Settings + connected, Android 13+ "restricted settings" via the AppOps entry `android:access_restricted_settings`, microphone, notifications incl. the user's switch, battery-optimisation exemption, `Build.MANUFACTURER`/`BRAND`, SDK level) and opens system screens (App info, notification settings, "run in background" dialog, a phone maker's screen by component name). |
| `permissions/PermissionLogic` (pure) | The rules behind the probe (restricted-settings state, parsing `ENABLED_ACCESSIBILITY_SERVICES` incl. the short `pkg/.Class` form and look-alike packages, notifications on/off). JVM-tested. |
| `loopback/LoopbackServer` + `LoopbackHttp` (pure) | AI-5: one-shot HTTP listener bound to `127.0.0.1` only, for browser sign-in redirects. Accepts only `GET <path>` with `Host: 127.0.0.1:<port>` and the expected `state` (constant-time compare); any other request gets an error page and it keeps waiting; times out (max 15 min); each connection on its own short-lived thread (at most 16 at once; further connections are closed straight away until one finishes) with a 2 s read timeout, so idle connections cannot block the real redirect; `reuseAddress` set before bind; 8 KB header cap; static page with `no-store`, `no-referrer`, CSP `default-src 'none'`, and a "Return to the app" link (app schemes only). Generic: knows nothing about OpenAI. JVM-tested with real sockets. |
| `PhoneAgentModule` | The Expo module (`PhoneAgentCore`) exposing all of the above to JS. |

## Compact screen JSON (format v1)
```json
{"v":1,"sid":12,"pkg":"dev.balraj.phoneagent.sandbox","ts":1765870000000,"w":1080,"h":2400,"truncated":false,
 "nodes":[{"i":0,"id":"message_input","desc":"Message","cls":"EditText","b":[20,2220,840,2360],"f":"ce"},
          {"i":1,"id":"send_button","text":"Send","cls":"Button","b":[860,2220,1060,2360],"f":"c"}]}
```
- `i` index for actions on this snapshot; actions must pass the same `sid`, otherwise `ELEMENT_NOT_FOUND` ("screen changed, read again").
- `id` view id without package; `cls` short class name; `b` bounds; `f` flags: **c**lickable, **e**ditable, **s**crollable, **p**assword, chec**k**ed (M4: a switch/checkbox that is on; a clickable row whose switch is on carries `k` too).
- Rules: drop invisible / zero-size / off-screen nodes; drop plain containers (keep children); merge text-only children into a clickable parent; never include password text; dedupe; cap 300 nodes (`truncated: true`); remove control characters and line separators from text, ids, class names and the package (M4, AGT-8 — ids/classes are not quoted in the text sent to the AI).
- JS logs a token estimate (~chars/4) for every read (AGT-5 cost tracking).
- Harness fixtures in `tests/harness/fixtures/` use exactly this format; recorded screens from debug reports can be dropped in as new fixtures.

## JS API (`src/native/agent.ts`, types in `modules/seedha-agent/src/PhoneAgentCore.types.ts`)
`awaitLoopbackCallback(port, path, state, timeoutMs, returnUrl)` → `{ok, query}` or `{ok:false, error: TIMEOUT|CANCELLED|PORT_BUSY|IO}`, `cancelLoopbackCallback()` (M3); `isServiceEnabled`, `openAccessibilitySettings`, `getPermissionStates`, `openAppDetails`, `openNotificationSettings`, `requestBatteryExemption`, `openComponent(pkg, cls)` (each opener returns false if the phone has no such screen), `readScreen`, `openIntent(spec)` (M4: IntentGuard, then start), `askConfirmation(question, timeoutMs)` → `confirm|cancel|timeout|unavailable` (M4), `notifyResult(title, text)` (M4), `tap(sid,i)`, `typeText(sid,i,text)`, `scroll(sid,i,forward)`, `back`, `home`, `openApp(pkg)`, `waitForChange(ms)`, `sleep(ms)` (native timer for background loops), `startForeground/updateForeground/stopForeground`, `showPill/updatePill/hidePill`, `isStopRequested/requestStop/clearStop`, `getRecordedScreens`, `setRecordingEnabled`, `clearLocalData` (account deletion: screen buffer + saved AGT-9 results), `startNativeLoopTest/getNativeLoopResult`. `sleep` resolves `false` if STOP woke it. Events: `onStop`, `onNativeLoopFinished`, `onServiceStateChanged`. Action results: `{ok:true}` or `{ok:false,error:<category>,message}`.

On web and in Jest the module is absent; `src/native/mock.ts` stands in (by default a sideloaded Android 14 phone with nothing allowed: service OFF, actions return `PERMISSION_MISSING`). Tests can set `globalThis.__PHONE_AGENT_MOCK__ = { permissions: {...} }` to pretend permissions are on, and read `opened` to see which screens the app tried to open. M4: `screen` (a compact screen object) makes `readScreen` return it and records every action/intent in `actions`; `confirm` sets the pill's answer; `notified` collects result notifications.

## Config plugin (`plugin/withPhoneAgent.js`)
At `expo prebuild` it adds to the app: the accessibility service (`BIND_ACCESSIBILITY_SERVICE`, `res/xml/phone_agent_accessibility.xml` with `canRetrieveWindowContent`, `canPerformGestures`, `flagReportViewIds`, `flagRetrieveInteractiveWindows`, `flagIncludeNotImportantViews`), the foreground service (`specialUse` + subtype property), the Stop receiver, permissions `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS`, `WAKE_LOCK`, `RECORD_AUDIO` (voice commands), `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (the system "let it run in the background" dialog; fine outside Play, see DECISIONS), `com.android.alarm.permission.SET_ALARM` (M4 quick actions alarm/timer; normal permission). Deliberately **not** `CALL_PHONE` or `SEND_SMS`: quick actions only open and pre-fill (a test checks this). a `<queries>` entry for launcher apps (so `openApp` works on Android 11+), and string resources (service label = brand name from `src/brand.ts`). No `SYSTEM_ALERT_WINDOW`.

## Android notes
- Android 13+ sideloaded apps: the user must "Allow restricted settings" before enabling the service (ONB-2 step b). Detected from AppOps: ✓ only for `MODE_ALLOWED` (Android 13–14 also `MODE_DEFAULT`). On Android 15+ `MODE_DEFAULT` is read together with `getInstallSourceInfo()`: not installed by a known store → ✗, store or unknown → "?". If the phone doesn't report the op at all, "?" and the instructions anyway. Unverified on a real phone until the next checkpoint.
- Android 13+: notification permission is requested at runtime before the first background task, otherwise the notification is hidden (the service still runs).
- Android 14+: foreground services need a type; we use `specialUse` (fine outside Play; Play would require a justification — Play listing is a Phase 2 decision).
- React Native debug builds add `SYSTEM_ALERT_WINDOW` for the dev menu; preview/production (release) builds do not.

## Build & test
```
npx expo prebuild -p android --no-install
cd android && ./gradlew :seedha-agent:compileDebugKotlin :seedha-agent:testDebugUnitTest
./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a   # full app, ~6 min first time
```
