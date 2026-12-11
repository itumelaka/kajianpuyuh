# M01 — System Foundation

Status: **SECURITY_TEST_PENDING** (automated checks pass; awaiting reviewer approval and a first deploy test on a dev Apps Script project).

## Scope
Repository hygiene, environment separation, secret and dependency scanning, CI, and a minimal web app shell (3D theme, real loading state, rolling numbers, reduced motion). No authentication, no data storage, no spreadsheet access.

## Trust boundaries and threats considered
- Public repository → risk of leaked secrets, private IDs, research data or the private handover. Controls: `.gitignore`, tracked-file test, gitleaks on full history in CI.
- CI supply chain → actions pinned by commit SHA, `contents: read`, no persisted credentials, gitleaks binary verified by SHA-256, Dependabot for actions.
- Web app exposure → access `MYSELF` until approved; no data scopes; anti-framing default; only `doGet` and `getHealth` callable; health returns no personal data.
- Client → no `innerHTML`/eval/inline handlers/external scripts/browser storage; server errors are not shown raw.
- Environment mix-ups → `APP_ENV` allowlist, fails closed.

## Gate checklist
| Check | Result | Evidence |
|---|---|---|
| Secret scan, full history | Pass | gitleaks 8.30.1, 1 reviewed false positive (prose) recorded in `.gitleaksignore` |
| Secret scan detects a planted key | Pass | Synthetic key outside repo detected |
| Dependency scan | N/A | No runtime or dev dependencies; Dependabot watches GitHub Actions |
| Repo hygiene tests | Pass | `tests/repo-hygiene.test.mjs` |
| Manifest least privilege | Pass | `tests/manifest.test.mjs` |
| Static client/server safety | Pass | `tests/gas-static.test.mjs` |
| Server behaviour (stubbed) | Pass | `tests/gas-runtime.test.mjs` |
| Negative/mutation checks | Pass | Injected `innerHTML`, public access, tracked `.env.*`, `SpreadsheetApp` use: each made the suite fail |
| Deploy on real dev GAS project | **Pending** | Needs owner to create dev project (see below) |
| Reviewer approval | **Pending** | PR review |

Test run: 19/19 pass (`npm test`, Node 22).

## Platform limitations
Apps Script HTML Service serves pages inside a Google sandbox iframe, so custom HTTP headers and a full CSP cannot be set. Mitigated by safe DOM APIs only, no third-party scripts and escaped template output.

## Owner actions to close M01
1. Create a **dev** Apps Script project (private), set Script Property `APP_ENV=dev`, push `app/` with clasp and open the test deployment. Report whether the page loads and shows "Pelayan aktif".
2. Confirm CI passes on the pull request.
3. Review and approve the PR.
