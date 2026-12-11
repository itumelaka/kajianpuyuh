# Roadmap status

Statuses: NOT_STARTED / IN_PROGRESS / SECURITY_TEST_PENDING / BLOCKED / COMPLETE. A module is COMPLETE only with test evidence and reviewer approval.

| Module | Status | Notes |
|---|---|---|
| M01 Foundation | SECURITY_TEST_PENDING | See `modules/M01_FOUNDATION.md` |
| M02 Google Authentication | SECURITY_TEST_PENDING | See `modules/M02_AUTH.md`; portal on Pages + GAS API approved |
| M03 User/RBAC | SECURITY_TEST_PENDING | Allowlist in Script Properties; elevated roles bound to first Google `sub`; unit-tested |
| M04 Survey | SECURITY_TEST_PENDING | Portal form A–F, consent notice (DRAFT); wording needs research lead approval |
| M05 Storage/API | SECURITY_TEST_PENDING | Drafts, submit, idempotency, locks, rate limits, formula-injection guard |
| M06 Field Collection | SECURITY_TEST_PENDING | Officer-assisted visits, duplicate farm check |
| M07 Draft/Offline | SECURITY_TEST_PENDING | Server-side drafts only; PWA caches public shell only (no data offline) |
| M08 Dashboard | SECURITY_TEST_PENDING | Admin stats, paginated list, record view |
| M09 Analytics/Export | SECURITY_TEST_PENDING | Statistics, charts, PDF report; formula-safe CSV export; audited corrections |
| M10 Audit | SECURITY_TEST_PENDING | AUDIT_LOG for sign-in, submit, view, export; owner view |
| M11 Deployment | NOT_STARTED | |
| Public landing page + portal (GitHub Pages, PWA) | LIVE (dev) | `site/`; strict CSP; installable PWA |
