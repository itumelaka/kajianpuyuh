# M02 — Google Authentication

Status: **SECURITY_TEST_PENDING** (automated tests pass; live sign-in with a government Workspace account passed on 2026-12-11; allowlisted admin role verified live; Gmail-account live test and reviewer approval pending).

## Decision (approved by project owner, 2026-12-11)
Google Identity Services cannot run inside the Apps Script page: Google rejects `*.googleusercontent.com` (the HTML Service origin) as an authorised JavaScript origin ("uses a forbidden domain"). Chosen architecture:

- **Portal** (sign-in, later the survey form): static page on GitHub Pages (`site/portal.html`), stable origin `https://itumelaka.github.io`.
- **API**: Apps Script web app `doPost`, executing as the owner. Transport is public (required for cross-origin calls without Google cookies); every protected operation is authorised from a server-side session.
- **Data**: private spreadsheet owned by the project owner; never shared with respondents.

Rejected: "execute as user accessing" — every farmer would see an unverified-app consent screen and data access would need a second project.

## Controls
- ID token verified on the server: RS256 signature against Google JWKS (cached, refreshed on unknown `kid`), `alg` pinned, `iss`, `aud`, `azp`, `exp`, `iat`, `sub`, `email_verified`.
- Login replay protection: server-issued one-time nonce (10 min), consumed under lock.
- Sessions: 256-bit random IDs, server-side, 6 h expiry, revoked on sign-out; kept in browser memory only. No cookies, so CSRF does not apply.
- Roles: private `ROLE_ALLOWLIST` Script Property; unknown users are respondents; admin/owner only for Google-owned identities (Gmail or Workspace `hd`). Deny by default via `requireSession_`.
- API: explicit action allowlist, 8 KB body limit, generic error codes, no stack traces.
- Portal: strict CSP (only GIS and the Apps Script API), no inline script/style, no forms, `textContent` only. Deployment values injected at build from repository variables and pattern-validated.

## Evidence
| Check | Result |
|---|---|
| Valid token → session; roles from allowlist | Pass (unit) |
| Forged key, tampered payload, stripped signature, `alg: none`, HS256 confusion, unknown `kid`, malformed/oversized | Rejected (unit) |
| Wrong `iss`/`aud`/`azp`, expired, future `iat`, unverified email, missing `sub`/email | Rejected (unit) |
| Nonce missing / not issued / replayed | Rejected (unit) |
| Sign-out revokes; bogus or tampered sessions rejected; role guard | Pass (unit) |
| API: malformed, oversized, unknown and prototype-name actions; masked internal errors | Pass (unit) |
| Mutation checks (remove aud check, nonce, signature, email_verified, hd rule) | Each caught |
| Live API (dev deployment): health, nonce, unknown/private action, bad JSON, forged token, bogus session | Pass (2026-12-11) |
| Live sign-in via Pages portal, government Workspace account (not allowlisted) | Pass: session issued, role defaulted to respondent (2026-12-11) |
| Live sign-in, allowlisted admin (government Workspace account) after private allowlist set in Script Properties | Pass: role admin (2026-12-11) |
| Live sign-in with a Gmail account (owner/admin) | **Pending** |

## Residual risks / follow-ups
- Public API transport: abuse limited by Apps Script quotas only; add per-session rate limits in M05.
- OAuth consent screen is in Testing mode. Basic-profile Sign-In still works for non-test users, so access control relies on the in-app role allowlist (verified live).
- `spreadsheets` scope covers all of the owner's sheets; use a dedicated owner account for production.
- Bind admin identities to Google `sub` at onboarding (M03).
