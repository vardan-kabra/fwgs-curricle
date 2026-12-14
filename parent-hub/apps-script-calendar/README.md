# Student Calendar feed (Apps Script)

Feeds the Parent Hub's **Academic calendars** section (`parent-hub/assets/student-calendar.js`)
with the school's Google Calendar, live. It returns only each event's **title and dates**,
the same calendar that is already public on fwgs.in/school-calendar.

Until this is deployed, the Parent Hub shows the snapshot in
`parent-hub/assets/student-calendar-snapshot.js` (taken from fwgs.in on 14-Dec-2026).

## Deploy (once)

1. Sign in with an **@fwgs.in account that can see the "FWGS Student's Calendar"**.
2. [script.google.com](https://script.google.com) → **New project** → paste `Code.gs`.
   Project Settings → tick "Show appsscript.json manifest" → paste `appsscript.json`.
3. Select `ping` → **Run** → allow the Calendar permission. The log should say e.g. "369 events".
4. **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone (parents are not signed in to Google inside the Parent Hub)
5. Copy the `/exec` URL into `parent-hub/assets/student-calendar.js` → `var ENDPOINT = "…"`,
   commit and push. Cloudflare Pages deploys it in about a minute.

Check: opening the `/exec` URL in a browser shows `{"ok":true,"events":[…]}`.

## After a code change

Deploy → Manage deployments → edit (pencil) → Version: **New version** → Deploy.
The `/exec` URL stays the same.

## How it is shown

`student-calendar.js` classifies events by title exactly as fwgs.in does (`Cycle N`, `D1`–`D6`,
`(H)`/holiday/long weekend, break/vacation, mock/exam, SLC/exhibition/TOK…, re-opens/graduation…,
`Student Working`). Keep the event titles in Google Calendar in that style. The rules are a port of
`protego-nucleus/fountainhead-websites` `sites/group/src/lib/live-calendar.ts`; if the website changes
them, change `classify()` here too.
