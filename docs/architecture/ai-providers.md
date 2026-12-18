# AI providers

**In short:** The app does tasks with an AI service the user chooses: their ChatGPT plan ("Continue with ChatGPT", still switched off until tested on a phone), Google Gemini (free key), OpenAI or Anthropic Claude (paid keys). The phone talks to the AI service directly; our server never sees AI traffic or keys. Keys are kept only in the phone's encrypted storage and are shown masked. Every provider sits behind one small interface, so the agent does not care which AI it is using, and adding a provider is one new file. Default models come from remote config, so they can change without an app update.

Diagram: `../diagrams/chatgpt-sign-in.drawio` (+ `.png`) for the ChatGPT sign-in; `../diagrams/architecture.drawio` for the big picture.

## The interface (AI-6, `src/ai/types.ts`)
`AIProvider.complete({ messages, tools, model, signal }) → { toolCall | text, usage: { inputTokens, outputTokens }, latencyMs, raw? }`

M7 (USE-1): the agent loop records every answer's `usage` (the provider's own counts) and `latencyMs` per call in `TaskResult.aiCalls`; they feed My usage and the `ai_calls` table (`analytics.md`).
- `messages`: neutral list (`system`, `user`, `assistant` with optional `toolCall`, `tool` results). `tools`: name, description, JSON schema.
- `raw`: the provider's own data for the assistant turn (Gemini "thought signatures", Claude thinking blocks, OpenAI encrypted reasoning). The agent loop stores it on the assistant message and the same provider sends it back on the next request. Newer models reject follow-up requests without it (verified live for Gemini 3.5).
- `signal`: STOP. Every provider passes it to `fetch` (AGT-4).
- Errors: `ProviderError` (`src/ai/errors.ts`) with a `kind` (`auth`, `quota`, `rate_limit`, `network`, `model`, `server`, `bad_request`, `refused`, `unknown`) and an analytics category (`AI_AUTH`, `AI_QUOTA`, `AI_RATE_LIMIT`, `AI_NETWORK`, else `UNKNOWN`). Messages are redacted before they can reach a log, and every header value we sent (key, token) is cut out of an error body before it is read (`scrubSecrets`); the ChatGPT token endpoint does the same for the code, verifier and refresh token.
- `ScriptedProvider` (`src/ai/scripted.ts`) implements the same interface for tests and the scripted demo.

Shared helpers: `src/ai/convert.ts` (turn list with paired tool-call ids, "always call exactly one tool" rule), `src/ai/http.ts` (`aiRequest`: 90 s timeout, STOP, typed errors, one automatic retry after 1.5 s for "provider busy" (5xx/529) or a dropped connection — never for key, credit or rate-limit errors), `src/ai/sse.ts` (stream parser).

## Providers
| Provider | File | Endpoint | Auth | Notes |
|---|---|---|---|---|
| Gemini | `gemini.ts` | `POST generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` | `x-goog-api-key` header (never in the URL) | Tools as `functionDeclarations` with `parametersJsonSchema`; `toolConfig` mode `ANY`; usage = prompt + candidates + thoughts tokens. Free-tier 429s are rate limits, not "no credit". |
| OpenAI | `openai.ts` | `POST api.openai.com/v1/responses` | `Authorization: Bearer <key>` | Responses API, `store: false`, `tool_choice: required`, one call per turn, `include: reasoning.encrypted_content` and replay. `insufficient_quota` → no credit. |
| Claude | `anthropic.ts` | `POST api.anthropic.com/v1/messages` | `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true` | `tool_choice: auto` (newer Claude models refuse forced tool choice) + one-tool rule in the system prompt; `max_tokens` 4096; tool results first in a user turn; "credit balance is too low" → no credit; 529 → server busy. Tested with mocks only (the API is blocked in the build sandbox). |
| ChatGPT plan | `chatgpt.ts` + `siwc/` | `POST api.openai.com/v1/responses` | Bearer access token from the sign-in | Same Responses code with `stream: true` (required) and `store: false`; the whole stream is read, then parsed. 401 → refresh once and retry; plan limit → "usage limit" message. |

`registry.ts` builds the right provider for a choice; keys are read from secure storage at call time and go straight into the header.

## Keys and settings (AI-2, AI-4)
- `src/ai/secrets.ts`: Android → `expo-secure-store` (encrypted with an Android Keystore key). Long values are split into chunks. Web build (tests only) → memory, never `localStorage`. Names: `ai.key.gemini|openai|anthropic`, `ai.chatgpt.tokens`, `ai.chatgpt.client_id`, `ai.chatgpt.host_id`. "Delete my account" wipes them all.
- `src/ai/settings.ts` (AsyncStorage `ai.settings.v1`): chosen provider + model per provider. No secrets.
- Models: remote config `default_models` (one per provider: fast, cheap, good at tool use) and `model_options` (picker list). The user can pick from the list or type another model id. Values are validated; a provider missing on the server keeps the built-in default.
- UI never shows a saved key: only `••••••••` plus the last 4 characters. The key box is a password field with autocorrect and autofill off.
- `tests/unit/aiKeySafety.test.ts` proves no key reaches log lines, debug reports, requests to our backend, AsyncStorage, request URLs or other providers.

## Screens (AI-1, AI-3)
- `src/app/ai.tsx` (Settings → AI connection; also linked from home): one card per provider; open card shows key box or saved mask, "How to get a key", model picker, **Test connection**, "Use this".
- `src/app/ai-help/[provider].tsx`: numbered steps in plain words + buttons to the providers' official pages (no screenshots: providers change their pages often).
- Test connection (`src/ai/connection.ts`) sends one tiny request ("call the done tool") and explains the result: key not accepted · no credit / billing · rate limit or free daily limit · ChatGPT plan limit · no internet · model not available · provider having problems.

## Continue with ChatGPT (AI-5, `src/ai/siwc/`)
1. First time: `client_id=dynamic_agent_client`, a stable `ext_agent_host_id` (`urn:uuid:<random>` per install), `agent_name_hint` = the app's display name (from `brand.ts`). Later: the client id OpenAI issued.
2. PKCE S256 (`pkce.ts`, RFC 7636 test vector in the unit tests), `state`, `nonce`, `resource=https://api.openai.com/v1`, scope incl. `chatgpt.tokens.use.direct`.
3. The native listener (`modules/seedha-agent/.../loopback/`) binds `127.0.0.1:1455` before the Custom Tab opens; it accepts only `GET /auth/callback` with `Host: 127.0.0.1:1455` and our `state`, serves a script-free "go back to the app" page, and gives up after 10 minutes. Each connection is handled on its own short thread with a 2 s read timeout (max 16 at once), so idle connections from other apps cannot delay the real redirect. A foreground notification keeps the app alive while the user is in the browser.
4. Code exchange (form POST) with the verifier and the issued client id; the answer must have access + refresh tokens, `expires_in`, and the plan scope. Tokens go to secure storage.
5. Refresh 2 minutes before expiry, or after a 401; one refresh at a time (refresh tokens rotate). A rejected refresh signs the user out.
6. Sign out deletes the tokens from the phone (the issued client id and host id stay for next time). Remote revocation is an open question.

**Status:** built and tested with mocks; the endpoints and parameter names are assumptions taken from third-party summaries because OpenAI's docs site was not reachable from the build sandbox (QUESTIONS 6). They are in remote config (`siwc`, OpenAI hosts only) so they can be corrected without an app update. The button only appears when remote config `feature_flags.siwc_enabled` is true (default false). Proof needs a ChatGPT Plus account on a real phone (PHONE-CHECKLIST M3).

## Practice with your AI (phone proof)
`src/ai/practice.ts`: the practice-demo task, but the real AI chooses each step. Fenced: it may only open/touch the practice app, can never tap Send/Pay/Buy/Delete (English + Hindi words), and refuses a tap on any index that is not in the latest screen (fail closed). Shown only in test builds — development/preview, same switch as the Debug screen (`isAiPracticeVisible`, owner decision QUESTIONS 8). Home → "Practice with your AI". Real tasks in other apps come with M4 (agent core) and M5 (safety).

## Live tests
`tests/live/gemini.live.test.ts`, run only by `npm run test:live` (needs `GEMINI_API_KEY`; not part of `npm test`): test connection, wrong key → "not accepted", and the practice task on the pretend phone with real Gemini (never taps Send). Provider-side 429/5xx/timeouts are logged as INCONCLUSIVE instead of failing (see `testing.md`). OpenAI and Claude: mocks only (no key / blocked host in the build sandbox).
