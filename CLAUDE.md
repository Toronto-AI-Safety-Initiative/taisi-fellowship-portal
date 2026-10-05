# TAISI Fellowship Portal

Portal for the F26 intro fellowship, at fellowship.taisi.ca. Three kinds of account:

- **Fellows** read the week's readings, mark them done, rate them and log time (⋯ menu), and keep private notes per week in the right-hand panel. New fellows get a collapsible "Get started" checklist: the confirmation form and week 1 readings.
- **Facilitators** see the week's facilitator guide (and can keep their own edited copy), readings (which they can rate too), take attendance, and send a session report. Pinning the guide or the readings keeps it beside whichever tab is open (`?pin=`).
- **Anyone** (no account) can open `/confirm` (the confirmation form, saved to the `Confirmation Form` table) and `/curriculum/technical` or `/curriculum/governance` (the published readings for a track).
- **Admins** (anyone with a verified @taisi.ca email) get `/admin`: a read-only view of the cohorts, the cohort planner (Make cohorts: drag fellows into cohorts, pick times, suggest a matching, finalize to Airtable), People (by cohort: contact details, sign-up and confirmation form, attendance, dropped out or declined), Sessions (who is coming to each upcoming session; drag a fellow to another cohort to move them for that week), link or create each cohort's doc, open any cohort's page, edit cohort details, view all feedback, edit weeks, readings and guides, send inbox reminders, and set the links behind the portal's buttons.

Layout: a top bar (cohort name, next meeting with a green dot while a session is on, inbox bell, cohort doc, feedback buttons with a check once this week's is sent), weeks down the left, the page in the middle, notes on the right. Both side columns fold away (remembered per device).

Everything is stored in the **F26 Intro** Airtable base (`app16GwTflH97nQy5`).

## Commands

- `npm run dev` / `npm run build` (build is the type check; no tests)
- `.env.local` needs `AIRTABLE_PAT` and `SESSION_SECRET` (see `.env.example`). The PAT lives at `~/.claude/taisi-secrets.env`. Without `SMTP_USER`/`SMTP_PASS` (a Zoho mailbox and its app password), sign-up links are printed to the dev server log instead of emailed.
- `node scripts/setup-airtable.mjs` creates the portal's tables and fields in a base (idempotent). Use it when cloning the base for a new term, then update the IDs in `src/lib/schema.ts`.

## How it fits together

- **All Airtable access uses table and field IDs** from `src/lib/schema.ts`, so renaming a column in Airtable is safe. Deleting one is not: the request fails with `UNKNOWN_FIELD_NAME`.
- **Roster:** `Fellows` (with a `Cohort` link, and `Email` or a linked `Applicant` for email matching) and `Facilitators` (`Cohorts`, `Email`). `Cohorts` has `Cohort Name` (the formula shown in the top bar, trailing dashes trimmed), `Current Week` (the week the portal opens on), `Meeting day` / `Start time` / `End time` / `First meeting time` / `Last meeting time` (for "next meeting"), `Meeting location`, `Address` (street address, linked to a map in the top bar), and `Session Doc` (linked at the top of the page; falls back to the Shared doc link).
- **Content:** `Weeks` (Number 0 to 6, Title, Published, Goals shown as "About this week", Facilitator guide, all Markdown rich text; `Governance title` and `Governance goals` replace Title and Goals for governance cohorts when set, via `weekForTrack`, as does `Governance next week` for `Next week` (the "peek at next week" at the bottom of the page, marked subject to change); the old Reflection prompts field is no longer shown) and `Readings` (linked to a Week, Section, Order, Time, Note, and optional `Parts`: one "Title | link" per line, shown as an expandable list, e.g. the videos in a playlist; `Heading`, a small heading within the section; `Instead of`, another reading this one stands in for, listed under it and open by default). Fellows get a week from the day of their cohort's session before it (`src/lib/schedule.ts`, counted weekly from `First meeting time`); locked weeks show a lock and their topic. Facilitators and admins see every week. Admin edits are a draft: the admin view's Publish button copies a week's text and readings into `Weeks.Live` (JSON), which is what fellows and facilitators see (`liveContent` in `src/lib/data.ts`); facilitators also see unpublished weeks from the draft. Adding readings takes pasted links; `src/lib/metadata.ts` fills in title and reading time (230 wpm, YouTube running time). "Check with AI" (`/api/admin/readings/check`, `claude-opus-5`, needs `ANTHROPIC_API_KEY`) only suggests changes and runs only when pressed. The general facilitation guide is `content/handbook.md`.
- **Accounts:** `Portal Accounts`, one row per person who has set a password (Role Fellow, Facilitator or Admin; admins aren't linked to a person). Deleting a row lets that person set up again.
- **Onboarding:** the confirmation form (`/confirm`, also opened from the checklist) adds a `Confirmation Form` row linked to the fellow (the signed-in fellow, else by email, else by exact name). That link is how the checklist and the admin People tab know it's done. It also copies the Discord ID to `Discord userid` on `Fellows`.
- **Personal guides:** a facilitator's edited copy of a week's guide is stored in `Notes.Personal guide` (per facilitator per week); empty means they see the original from `Weeks`.
- **Inbox:** `Reminders` rows (audience Everyone/Fellows/Facilitators, optional cohort). Marking one done appends its id to the person's `Dismissed reminders` on `Portal Accounts`.
- **Feedback forms** open as a panel at the right (`Sheet` with `panel`), not a modal, so the page stays usable while writing. Answers are kept in `localStorage` (`portal:draft:…`) until sent, so closing or reloading doesn't lose them.
- **Feedback checkmarks:** a fellow's session feedback adds the week to `Feedback given` on their `Fellows` row (the feedback row itself stays anonymous unless they tick "Include my name"). A facilitator's check comes from their row in `facilitator feedback form`.
- **Button links:** `Portal Settings`, one row per name in `SETTINGS` (`src/lib/schema.ts`). An empty feedback link means the built-in form.
- **Written by the portal:** `Reading Logs`, `Notes`, `Cohort Visits`, the `Week N attendance` columns on `Fellows`, and rows in `participant feedback form`, `facilitator feedback form` and `anonymous feedback`. The first three are upserted on their `Key` column.
- **Attendance:** facilitators mark their own fellows in `Week N attendance`. Adding a fellow from another cohort writes a `Cohort Visits` row (`Planned` ticked); their own column changes to "Attended different cohort" only once the host marks them Present. Week 0 has no session and no column.
- **One-week moves:** the admin People tab's Move button puts a fellow in another cohort's session for one week: a `Cohort Visits` row with `Planned` ticked, shown as a dashed → in their week column, and their own column set to "Absent with warning" if it was empty. The host facilitator's week page says "Joining this week", the home facilitator's says "At another cohort this week", and the fellow's page and top bar show the host cohort's time and place. The host ticks "Present" in attendance, which clears `Planned` and sets the fellow's column to "Attended different cohort". The admin Sessions tab (`src/components/admin/Sessions.tsx`) shows the same thing by session: every week that still has a session to come, each cohort's date and who is coming, with visitors dashed and fellows who are away listed underneath. Dragging a fellow to another cohort in that week makes the move; dragging them back to their own cohort undoes it (and clears the "Absent with warning" the move set). Session dates are counted weekly from `First meeting time` (`sessionDate` in `src/lib/schedule.ts`).

## Auth

`src/lib/auth.ts`. Passwords are scrypt-hashed. Sessions and emailed links are HMAC-signed with `SESSION_SECRET` (no server-side session store). A session carries a fingerprint of the password hash, so a reset signs out other devices. A setup link carries the fingerprint at the time it was sent, so it works once. Setup is email only: an existing account gets a reset link; a @taisi.ca address gets an admin setup link; an email on the roster (a facilitator's `Email`, or a fellow's `Email` or either email on their linked application) gets a setup link for that person; anything else is told to use the email they applied with.

**Sign-in from admin.taisi.ca:** `/api/auth/sso?token=...` (`src/app/api/auth/sso/route.ts`) accepts a 60-second Ed25519 token signed by admin.taisi.ca for audience `fellowship.taisi.ca`, checked against `ADMIN_SSO_PUBLIC_KEY` (the PEM served at https://admin.taisi.ca/api/sso/public-key). It signs the person in to their Admin account (creating one without a password if needed) and opens `/admin`. admin.taisi.ca decides who may do this (`apps:f26-admin`). Without the env var the route refuses every token and password sign-in works as before.

**Previews:** the admin top bar's Preview buttons link to `/preview/fellow` and `/preview/facilitator`, which show the portal as a stand-in "Preview fellow" or "Preview facilitator" in the first cohort; `/preview/exit` goes back. Nothing done in a preview is saved: `withViewer` answers every write with success without touching Airtable. On a local dev server with `PORTAL_DEMO=1` in `.env.local`, these work without signing in, and `/preview/admin` opens the admin view.

## Caching

Reads go through the Next data cache with tags (`roster`, `accounts`, `content`, `settings`, `reminders`, `reports`, `visits`). Writes call `expire(tag)`. Roster and content are cached 60s, so edits made directly in Airtable show within a minute. A fellow's own reading logs and notes are read fresh.

## Submit an issue

The corner "Submit an issue" button slides out a small form (no dialog) that posts to `/api/report`, which opens a GitHub issue; the button then shows "Submitted" in green for a few seconds. It needs `GITHUB_REPO` (`owner/name`) and `GITHUB_TOKEN` (fine-grained, Issues read/write on that repo). Without them it tells the user to email instead.

## Design rules

Warm paper background (`paper`) with softly rounded panels (`.card`), fields and buttons. No dropdowns: choices are tap-to-pick buttons (`Chips`). Form labels use the Airtable field wording; don't add explanatory copy to forms without asking. Reading icons come from Google's favicon service. No em dashes in copy. Plain, direct language. Purple (`accent`) carries buttons and links; amber only on purple, as a small highlight, or for stars.

## Deployment

- Code: private repo `Y0sya/taisi-fellowship-portal`. Hosting: Vercel project `taisi-fellowship-portal` in "Yosya's projects", at https://taisi-fellowship-portal.vercel.app and `fellowship.taisi.ca` (DNS at Squarespace: a CNAME for `fellowship` and a TXT for `_vercel`).
- Until Vercel's GitHub app is connected to the repo, deploy with `npx vercel deploy --prod` from this folder (`.vercelignore` keeps the PDFs, zip and env files out of the upload).
- Production env vars: `ADMIN_SSO_PUBLIC_KEY` (optional, for admin.taisi.ca sign-in), `AIRTABLE_PAT`, `AIRTABLE_BASE_ID`, `SESSION_SECRET`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `GITHUB_REPO`, and for email `SMTP_USER`/`SMTP_PASS` (Zoho; host `smtp.zoho.com`, port 465). Without them the live site tells people sign-up email isn't working rather than pretending it sent. "Report a problem" also needs `GITHUB_TOKEN`.
- New cohorts: content (weeks, readings, guides, links) lives in Airtable and is edited from the admin view, so reusing the site means a new base (run `scripts/setup-airtable.mjs`, then update the IDs in `src/lib/schema.ts`) or clearing this one's roster and content.
