# Name and logo (trademark policy)

**In short:** the code is free to use, change and share under the Apache License 2.0 (`LICENSE`). The
**name and logo are not.** If you publish your own version of the app, give it your own name and icon, so
nobody mistakes your copy for the official app.

## What is reserved

- The app's name. Today that is the working name **"Seedha"**; it may change (for example to "Kar De"). The
  current name always lives in one place: `src/brand.ts` (`displayName`). This policy covers the current name
  and any later one, and names that look or sound confusingly similar.
- The app's icon and logo (the images in `assets/`).
- The official Android application id `dev.balraj.phoneagent` and the official download places listed in
  `src/brand.ts` (`officialDownloadPrefixes`).

The Apache License itself says so too (section 6): it does not grant permission to use the licensor's names
or marks, except to describe where the code came from.

## You may

- Use, study, change and share the code — including commercially — under the Apache License 2.0.
- Say truthfully that your app is "based on" or "a fork of" this project, with a link to this repository.
- Use the name when you talk or write about the official app (reviews, articles, tutorials).

## You may not (without written permission from the maintainer)

- Publish an app, website or package under the name or a confusingly similar name, or with the logo.
- Make your copy look official: the official application id, the official signing key fingerprint, the
  official download links, or wording such as "official" or "the real" app.
- Suggest that the maintainer supports or checked your version.

## Renaming a fork — checklist

All of this lives in `src/brand.ts` and `app.config.ts`:

1. `displayName`, `tagline`, `scheme`, `slug`, `expoOwner` — your own.
2. `androidPackage` and `sandboxAndroidPackage` — your own (e.g. `com.example.myagent`), so your app never
   installs over, or is confused with, the official one.
3. Replace the icon and splash images in `assets/`.
4. `releasesUrl`, `officialDownloadPrefixes`, `sourceUrl` — your own repository / download pages.
5. `officialSigningCertSha256` — `null` or the fingerprint of **your** signing key.
6. `contactEmail` — your own.
7. Point the app at your own backend (see "Run your own copy" in `README.md`).

## Questions

Open a GitHub issue, or write to the contact address in `src/brand.ts` (see also `SECURITY.md` for anything security-related, such as a fake copy of the app). Registering the name as
a trademark may happen later; this policy applies either way.
