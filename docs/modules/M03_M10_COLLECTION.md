# M03–M10 — Data collection (portal + API)

Status: **SECURITY_TEST_PENDING** (unit tests pass; live dev deployment; reviewer approval pending).

## What exists
- Roles from the private allowlist (Script Properties). Elevated roles are bound to the first Google account (`sub`) recorded for that email; a different account with the same email is downgraded to respondent and audited.
- Survey A–F (provisional fields) with a DRAFT consent notice; strict server-side validation (known fields only, types, lengths, numeric ranges, unit choices).
- Server-side drafts (owner-only, optimistic revision check, 30-day expiry). No answers are stored in the browser.
- Self submission and officer-assisted submission (verified officer, separate respondent, field-visit record, duplicate-farm check, never auto-merged).
- Idempotent submit under a script lock; per-user rate limits; formula-injection neutralised in Sheets and CSV.
- Admin dashboard, paginated list, record view (audited), CSV export (audited, rate-limited). Owner-only audit view.

## Data-collection gate
Until the research lead approves the questions and consent notice, every submission is stored with status `TEST` and the portal shows a test banner. After approval, the owner sets Script Property `COLLECTION_OPEN` to `true` (Apps Script editor only; not reachable from the web).

## Approval
- 2026-12-11: owner approved questions, consent notice and the whole system for live collection (GO).

## Pending
- Correction workflow (`adminUpdateResponse`) and export/correction permission split: awaiting owner decision.
- Reviewer approval.
