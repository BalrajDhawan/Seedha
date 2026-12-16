# Building Seedha in Claude Code on the web — one-time setup

Everything is built in the cloud at **claude.ai/code**. Your laptop isn't needed until much later. Your phone is used at a few checkpoints to install test builds from a link.

## 1. Put the starter kit on GitHub (private for now)
Cloud sessions need the code on GitHub.
1. On github.com create a **private** repository named `seedha` (tick "Add a README").
2. Add the starter kit files to it. Easiest: ask Claude (in this chat) to push them for you once the repo exists. Or use GitHub's "Add file → Upload files" and drag in the unzipped folder, then check the hidden `.claude/agents/` folder made it in.
3. Install the **Claude GitHub App** on that repository when claude.ai/code asks you to (or at github.com/apps/claude).

## 2. Create the cloud environment (claude.ai/code → environment settings → New environment, name it `seedha`)

**Network access:** Limited, with "Allow package managers" ticked (this already covers npm, Gradle, maven.google.com, and `*.googleapis.com`, which includes the Gemini API). Add these under **Allowed domains**:
```
dl.google.com
expo.dev
*.expo.dev
*.supabase.co
api.openai.com
```
If a session reports a blocked site, add that domain here and start a new session.

**Environment variables** (add each when you have it — Claude will tell you when it needs one):
```
EXPO_TOKEN=            # expo.dev → Account settings → Access tokens (lets the cloud build APKs)
SUPABASE_ACCESS_TOKEN= # supabase.com → Account → Access tokens (lets it run database changes)
SUPABASE_PROJECT_REF=  # the short id in your Supabase project URL
GEMINI_API_KEY=        # aistudio.google.com → Get API key (free tier; for live agent tests)
BASH_DEFAULT_TIMEOUT_MS=600000
BASH_MAX_TIMEOUT_MS=1800000
```
Never paste these into code, chat messages, or GitHub. The environment settings page is the only place.

**Setup script:** leave empty for the first session. In Milestone 0, Claude writes `scripts/cloud-setup.sh` (installs the Android command-line tools so the native part can be compiled) and asks you to paste it here, so later sessions start ready.

## 3. Start building
1. claude.ai/code → pick the `seedha` repo and the `seedha` environment → choose the model (Opus).
2. Paste the contents of `prompts/00-kickoff.md`.
3. Close the tab whenever you like — the session keeps running. Check from your phone in the Claude app.

## 4. Phone checkpoints (no laptop)
When Claude says a build is ready:
1. Open the link it gives (an Expo build page) on your Android phone and download the APK. Allow "Install unknown apps" for your browser when asked.
2. Install the **Seedha** test app and the **Sandbox** practice app the same way.
3. Follow the on-screen setup (Accessibility on; on Android 13+ also App info → ⋮ → "Allow restricted settings").
4. Run the test steps from `docs/qa/PHONE-CHECKLIST.md`.
5. If anything goes wrong, open Seedha → Settings → tap the version number 7 times → **Debug** → "Send debug report". Tell Claude in the session; it reads the report and fixes it.

## 5. What still needs the laptop later (maybe never)
- Testing on Android simulators of several versions, and fully automatic UI test runs.
- Hard-to-find bugs that the debug report can't explain.
- Making the final release signing key yourself, if you choose not to let Expo store it.
