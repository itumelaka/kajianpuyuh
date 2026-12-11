# Changelog

## 1.0.0 — 2026-12-11 (GO)
- Owner approved the system, questions and consent notice for live data collection (GO, 2026-12-11).
- Form version 1.0, consent version 1.0; `COLLECTION_OPEN=true` set in the dev deployment, which is the live system.
- Earlier TEST records stay marked TEST and are excluded from statistics and default exports.

## 0.4.0 — 2026-12-11
- M09: statistics (counts by method and day, numeric summaries per unit, frequent text answers), SVG charts, printable A4 report (save as PDF from the browser).
- Audited admin corrections with revision check and REVISIONS history.
- Fix: Date cells are written back as ISO text when a row is updated.
- Tests: 66/66; portal smoke test (form, assisted visit, correction, report, PDF) clean.

## 0.3.0-m10 — 2026-12-11
- M03–M10: role binding to Google `sub`, survey form A–F with DRAFT consent notice, server-side drafts, self and officer-assisted submission, farm duplicate check, admin dashboard, record view, formula-safe CSV export, audit log, rate limits.
- Data-collection gate: submissions are stored as `TEST` until the owner sets Script Property `COLLECTION_OPEN=true` after research-lead approval of the questions and consent notice.
- PWA: manifest, app icon, service worker caching the public shell only (API and sign-in never cached).
- Tests: 63/63 pass; headless portal smoke test with stubbed API, no console errors.

## 0.2.0-m02 — 2026-12-11
- M02 Google Sign-In: server-side ID token verification (`app/Auth.gs`), sessions, sign-out, role allowlist.
- JSON API (`doPost`) with action allowlist; portal page on GitHub Pages (`site/portal.html`).
- Private spreadsheet setup (`app/Setup.gs`) with handover tabs and PROVISIONAL questions; dev spreadsheet created.
- Decision: GIS cannot run inside Apps Script pages; portal on Pages + GAS API approved by owner.
- Tests: 48/48 pass.
- Fix: RSA verification wrongly rejected valid signatures starting with a zero octet (~1 in 256 sign-ins); now checks raw length per RFC 8017. Regression test added (49/49).
- Live: Pages portal published; sign-in with a government Workspace account passed (respondent role by default).
- Private role allowlist (1 owner, 5 admins) configured in Script Properties only; admin and owner roles verified live.

## 0.1.0-m01 — 2026-12-11
- M01 System Foundation: `.gitignore`, `.claspignore`, environment config (`APP_ENV`), clasp example, Apps Script shell (`app/`), automated tests (`tests/`), CI with tests and gitleaks secret scan, Dependabot for actions.
- Docs: `docs/ENVIRONMENTS.md`, `docs/ROADMAP.md`, `docs/modules/M01_FOUNDATION.md`.
- Tests: 19/19 pass locally; gitleaks full-history scan clean after one reviewed false positive.
- Deployed to private dev Apps Script project (web app v1, access: only myself); page and health check verified; anonymous request not served.
- Added Jabatan Perkhidmatan Veterinar logo (`assets/images/logo-dvs.png`, embedded in app via `app/Logo.html`).
- Added public landing page (`site/`) and GitHub Pages workflow (`.github/workflows/pages.yml`).
- Tests: 24/24 pass.
