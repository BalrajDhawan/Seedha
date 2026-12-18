# Privacy policy

DRAFT for owner review (version 2026-12-17). Not legal advice. Must be reviewed before public release.

## In short

- {{APP_NAME}} is an assistant that operates other apps on your Android phone when you ask it to.
- While a task you started is running, it reads the text on your screen and sends it to the AI provider **you chose** (for example Google Gemini or OpenAI), using **your own** key or account. In the public app we never see that screen text and never store it. (Test builds used by the developer can send debug reports that include screen text — see below.)
- Our server stores only your account, your consent choices, and usage numbers (how many tasks, how long, how many AI tokens). It does not store what was on your screen.
- What you typed as a command is stored **only if you switch on** "Help improve".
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
| Device: a random install id, phone model, Android version, app version | To support the app on your phone | Until you delete your account |
| Usage numbers per task: started/finished, success or failure type, number of steps, duration, AI tokens, AI provider and model, which apps were opened | To improve the app and keep costs visible | Until you delete your account |
| Command text (what you asked) | Only if you switch on "Help improve" | Until you switch it off or delete your account |

We **never** store: screen contents, your AI keys, passwords, one-time codes, or payment details.

Test builds (not the public app) can send a debug report that includes recent screen text; this is used only by the developer on their own phone.

## Legal basis

- **India (DPDP Act 2023):** we process personal data on the basis of your consent, given on the consent screen. You may withdraw consent at any time (Settings → Delete my account, or switch off "Help improve").
- **EU / UK (GDPR):** consent (Art. 6(1)(a)) for the agent and optional command text; performance of our agreement with you (Art. 6(1)(b)) for your account.
- **United States:** we do not sell or share personal information for advertising.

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
