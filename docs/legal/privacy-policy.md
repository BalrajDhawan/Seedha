# Privacy policy

DRAFT for owner review (version 2026-12-21). Not legal advice. Must be reviewed before public release.

## In short

- {{APP_NAME}} is an assistant that operates other apps on your Android phone when you ask it to.
- While a task you started is running, it reads the text on your screen and sends it to the AI provider **you chose** (for example Google Gemini or OpenAI), using **your own** key or account. In the public app we never see that screen text and never store it. (Test builds used by the developer can send debug reports that include screen text — see below.)
- Our server stores only your account, your consent choices, and usage numbers (how many tasks, how long, how many AI tokens, which setup steps you finished). It does not store what was on your screen.
- What you typed as a command is stored **only if you switch on** "Help improve". Numbers and addresses are removed first, but names and the words of messages in your commands are kept.
- If the app crashes, a crash report with personal details removed may be sent to our crash-reporting service (Sentry).
- **One switch turns it off:** Settings → "What we collect" lists exactly what is sent, and its switch stops usage numbers **and** crash reports at once.
- You can export your data or delete your account at any time from Settings.

## Who we are

{{APP_NAME}} is a free, open-source app. The data controller (the person responsible for your data) is the app's publisher. Contact: {{CONTACT_EMAIL}}.

## What the app can see

When you start a task, the app uses Android's Accessibility feature to read the visible text and buttons of other apps, and to tap, type and scroll for you. It does this **only while a task you started is running**. You can stop a task at any time with the STOP button.

Password fields are never read or typed into. Payment screens are never completed for you.

## Where screen text goes

Screen text and your command are sent **directly from your phone** to the AI provider you picked in Settings, to decide the next step. They do not pass through our server. That provider's own privacy policy applies to what you send it. Your AI key is stored only on your phone, in encrypted storage, and is never sent to us.

## Voice commands and spoken replies

If you speak a command, your phone's own speech recognition service (chosen by your phone's maker, often Google) turns your voice into text. Depending on your phone, that service may work on the phone or send the audio to its own servers; its privacy terms apply. {{APP_NAME}} never records, stores or uploads your voice; the recognised text is used exactly like a typed command. Spoken replies are made by your phone's own text-to-speech; one-time codes and money amounts are never read aloud.

## What we store on our server

| Data | Why | How long |
|---|---|---|
| Account: email address, sign-in method (Google or email code). If you sign in with Google, Google shares your name, email address and profile picture with us | To log you in | Until you delete your account |
| Consent records: what you agreed to, which version, when | To prove you agreed (required by law) | Until you delete your account |
| Device: a random install id, platform (Android), phone maker and model, Android version, app version, and when the app was last opened | To support the app on your phone | Until you delete your account |
| Usage numbers per task: started/finished, success or failure type, number of steps, duration, AI tokens, AI provider and model, which quick action was used, which apps were opened (their Android package names), app and assistant-instructions version | To improve the app and keep costs visible | Until you delete your account |
| Per AI request: AI provider, model, number of tokens, how long it took | To show your usage and find slow or failing AI services | Until you delete your account |
| Setup steps: which phone-setup steps you finished (for example "Accessibility switched on", "AI connected") and when | To see where people get stuck during setup | Until you delete your account |
| Command text (what you asked) — including any names and message words in it (for example "text Ravi I'll be late"); numbers (also spelled out), e-mail and payment addresses are removed, and commands that mention a password, PIN, code or payment are not stored at all | Only if you switch on "Help improve" (Settings → Privacy) | Until you switch it off or delete your account |

Usage numbers are sent in the background and kept on your phone until they can be sent; they are never needed for a task to work. Each person can only reach their own rows.

**Turning it off.** Settings → "What we collect" (also linked from the consent screen) lists exactly what is sent and has one switch, "Send usage numbers and crash reports". When you switch it off, the app stops crash reporting at once, deletes the usage rows still waiting on your phone, and sends no more usage numbers, setup steps, command text or crash reports; our server also ignores any that still arrive. Your choice is saved with your account and logged as a consent record. Numbers sent before you switched it off stay until you delete your account (or export them first). The app works the same with the switch off.

**Crash reports.** If the app crashes, it may send a crash report to Sentry (Functional Software, Inc., USA), our crash-reporting service: the type of error, the place in our code where it happened, the app version, your phone model and Android version. Reports are sent only after you have agreed on the consent screen, and never while "What we collect" is switched off. Before a report leaves your phone, the app cleans it: it keeps only a short list of common technical words from the error message and replaces every other word (such as a name), anything in quotes, every number, e-mail and payment addresses, keys and web-address paths; texts that look like money are removed whole, and no screenshot is taken. Crashes in the app's Android part are cleaned by Sentry's own server-side filters instead, which are less strict. Sentry keeps crash reports for at most 90 days. (Only in builds where crash reporting is set up.)

**On your phone only:** "My usage" (tasks and AI tokens per day, per AI provider) is counted on your phone and never uploaded as such; it is deleted with "Delete my account".

We **never** store: screen contents, your AI keys, passwords, one-time codes or payment details. We do not store the names of people you contact or your messages, **except** inside command text you chose to share with "Help improve".

Test builds (not the public app) can send a debug report that includes recent screen text; this is used only by the developer on their own phone.

## Legal basis

- **India (DPDP Act 2023):** we process personal data on the basis of your consent, given on the consent screen. You may withdraw consent at any time (Settings → Delete my account, switch off "Help improve", or switch off usage numbers and crash reports in "What we collect").
- **EU / UK (GDPR):** consent (Art. 6(1)(a)) for the agent and optional command text; performance of our agreement with you (Art. 6(1)(b)) for your account.
- **United States:** we do not sell or share personal information for advertising.
- Usage numbers and crash reports: legitimate interest in keeping the app working and its costs visible (GDPR Art. 6(1)(f)), within the consent you give on the consent screen (DPDP).

## Your rights

You can, from inside the app:
- **See and export** your data (Settings → Export my data).
- **Delete** your account and all data on our server and on the phone (Settings → Delete my account).
- **Withdraw** consent at any time.

You may also contact us ({{CONTACT_EMAIL}}) to correct data, ask questions, or complain. In India you may raise a grievance with our contact above and, after that, with the Data Protection Board of India. In the EU/UK you may complain to your data protection authority.

## Where data is stored

Our server runs on Supabase, in Mumbai, India (AWS region ap-south-1). If you live outside India, your data is stored outside your country. We use providers that offer standard contractual protections.

## Children

The app is not meant for children under 18 (India) or under 16 (EU). Do not use it if you are younger.

## Security

Every database table is protected so each user can only reach their own rows. Connections are encrypted. The app's code is public, so anyone can check what it does.

## Changes

If this policy changes in a way that matters, the app asks for your consent again.
