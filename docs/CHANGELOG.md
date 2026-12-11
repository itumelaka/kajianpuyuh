# Changelog

## 0.1.0-m01 — 2026-12-11
- M01 System Foundation: `.gitignore`, `.claspignore`, environment config (`APP_ENV`), clasp example, Apps Script shell (`app/`), automated tests (`tests/`), CI with tests and gitleaks secret scan, Dependabot for actions.
- Docs: `docs/ENVIRONMENTS.md`, `docs/ROADMAP.md`, `docs/modules/M01_FOUNDATION.md`.
- Tests: 19/19 pass locally; gitleaks full-history scan clean after one reviewed false positive.
- Deployed to private dev Apps Script project (web app v1, access: only myself); page and health check verified; anonymous request not served.
