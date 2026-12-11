# MASTER PROJECT HANDOVER — eSurvey Puyuh ITU

Version 0.3.1-public | Draft | Not approved for production

This is the public-safe edition of the internal master handover. The private original remains the authoritative reference for confidential research details and the six approved account identifiers. Never publish the private original, credentials, real records, private configuration, or security findings. README stays minimal.

## 0. Instructions to Claude / coding agent
Act as software engineer, UI/UX developer and technical research assistant. Use Bahasa Malaysia and English UK. Research lead approves the research instrument; technical coordinator manages implementation. Inspect actual repository HEAD and existing changes before editing. Do not overwrite work or invent test results. Develop one module at a time. Build → Harden → Test → Fix → Verify → Document → Commit. No security pass, no module completion. No live collection before research approval. Never request Google passwords. Report blockers and exact steps requiring owner access.

## 1. Project and baseline
- eSurvey Puyuh ITU, Institut Teknologi Unggas, Jabatan Perkhidmatan Veterinar.
- Repository: https://github.com/itumelaka/kajianpuyuh (public, main).
- Previously committed README.md, docs/DEVELOPMENT.md and docs/SECURE_DEVELOPMENT.md.
- At handover baseline, no deployed application, database, GAS, OAuth setup or actual security test confirmed. UI demo was a conceptual preview only.
- Private Drive folder and spreadsheet location, OAuth client and deployment configuration must be supplied through authorised private channels. Verify current status instead of assuming baseline remains current.
- Keep public README brief.

## 2. Research purpose
Identify quail market requirements, especially desired size, weight and characteristics. Separate current production, buyer demand as reported by farmers, desired characteristics and production gap. Do not assume bigger is better. Farmer reports are not direct measurements of all buyer demand. Additional buyer groups require research lead approval.
Research geography, population, sampling, study period, sample size, analysis unit, consent and retention remain subject to approval. One farm per study round is a proposed analysis unit, not a final decision.

## 3. Survey instrument — provisional engineering schema
All substantive research questions are open-ended: short text, paragraph or freely entered numbers. No forced research answer choices. Consent and operational choices are separate. Preserve raw answers, units, unknown, not applicable, blank and zero distinctly. Store numerical interpretations separately, without inventing midpoints. Use stable question IDs, versioning, applicability and repeatable child records when needed. The final wording, required fields and official consent must be obtained privately from the research lead. The following is a provisional field inventory for engineering, not an approved questionnaire.

| ID | Field / subject | Type / unit |
|---|---|---|
| A01 | Owner name | text |
| A02 | Farm name | text |
| A03 | Farm address | paragraph |
| A04 | Farming specialisation | text |
| A05 | Breed | text |
| A06 | Farming experience (proposed) | years/months |
| A07 | Current population (proposed) | birds |
| B01 | Housing system | paragraph |
| B02 | Housing area | m² |
| B03 | Cage type/design | paragraph |
| B04 | Cage dimensions by type | cm, repeatable |
| B05 | Birds per cage (proposed) | birds |
| C01 | Feed type/brand | text |
| C02 | Other feed/supplements | paragraph |
| C03 | Daily feed quantity (proposed) | g/bird/day |
| C04 | Feeding method (proposed) | paragraph |
| D01 | Average live weight | g/bird |
| D02 | Average processed weight, if applicable | g/bird |
| D03 | Marketing age (proposed) | days |
| D04 | Production constraints (proposed) | paragraph |
| E01 | Most requested size/weight | g/bird and explanation |
| E02 | Sales and packaging method | text |
| E02a | Birds per pack, if applicable | birds |
| E02b | Net pack weight, if applicable | g |
| E03 | Sale price and basis (proposed) | RM and unit |
| E04 | Market/channel | paragraph |
| E05 | Regular buyer category | text |
| E06 | Processing arrangement | paragraph |
| E07 | Marketing constraints (proposed) | paragraph |
| F01 | Desired size | paragraph |
| F02 | Desired live weight | g/bird |
| F03 | Desired carcass weight | g/bird |
| F04 | Desired age at target weight (proposed) | days |
| F05 | Desired breed traits (proposed) | paragraph |
| F06 | Reasons for desired traits | paragraph |
| F07 | Industry improvements/support (proposed) | paragraph |

Avoid unnecessary third-party identifiers. Research lead must approve units, carcass definition, reference period, applicability, wording and required/optional status. Pilot before release. Explain purpose, voluntary participation, data use, restricted access and contact channel before consent.

## 4. Identity and access
Google Sign-In is mandatory for self-submitting respondents and officers/admins. Exactly six approved Google accounts constitute the initial private allowlist; account identifiers are deliberately omitted. Proposed split: one owner/super admin and five admins, pending confirmation. Other authenticated users are respondents only. Never expose allowlist to browser or public Git.
Verify identity server-side; use stable Google subject (sub), verify account ownership and bind admin identities through approved onboarding. Do not rely on email_verified alone for non-Gmail third-party addresses. Deny by default; verify role and resource ownership on every operation; never accept client-supplied role or actor. Review revocation and role changes.

| Capability | Respondent | Admin | Owner (proposed) |
|---|---|---|---|
| Own submissions and drafts | Yes | Yes | Yes |
| Assisted submission | No | Yes | Yes |
| All records, analytics and export | No | Yes | Yes |
| Audited corrections | No | Yes | Yes |
| Manage instrument and role configuration | No | No | Yes |

Export/correction permissions and owner split require confirmation. Do not link assisted records to a respondent account based only on typed email/name.

## 5. User flows
Self: Google sign-in → notice/consent → farm profile → sections A–F → review → submit → confirmed receipt. Back/next, save draft, resume, own records. Post-submission editing policy pending.
Assisted: officer signs in → new visit → search/register farm → respondent consent → interview and entry using same instrument → review → submit → confirmed receipt. Farmer does not need Google account for assisted method. One officer can record many farms. Separate actual respondent from authenticated officer; capture SELF/ASSISTED, visit date, actor, respondent, consent, version and approved notes. Detect possible duplicate farms, never auto-merge.
Autosave and draft history proposed. Offline/sync optional pending approval and threat model: device isolation, expiry, account switching, logout cleanup, conflict handling and idempotency. Prefer online-only drafts if local protection is inadequate. No tokens in localStorage. GPS/photos optional only after explicit approval and consent.

## 6. UI/UX
Required visual direction: web-based 3D, red, blue, yellow, white, animated loading and rolling numbers. Proposed palette navy #123B78, red #C82032, yellow #F8C542, white #FFFFFF. CSS 3D cards, restrained glassmorphism, smooth transitions, animated progress and rolling section/dashboard counters. No heavy WebGL required. Mobile-first, tablet and desktop responsive, keyboard/focus, accessible contrast, large touch targets, reduced-motion support. Loading only during real operations, no fabricated counters or delays. Progress reflects actual relevant answers; support optional/N/A. Malay errors and safe retries. No real records in demos.
Admin dashboard: unique response counts, self/assisted, drafts, farm list, visits, resume draft, analytics, export, audit. Define metrics precisely. No public individual-level dashboard. Use approved branding.

## 7. Architecture — proposed, not final
GitHub for public-safe source/version control; private Google Sheets for proposed datastore. Initial candidate: GAS HTML Service with google.script.run; GitHub Pages may serve public landing page. Prove Google Identity Services or suitable Google OIDC flow works before committing to hosting. Test Gmail and government Workspace accounts. Execute-as-owner GAS may not expose external active-user email; execute-as-user may require inappropriate sheet access. Never make sheet public to fix login. If secure auth/session/abuse controls cannot be implemented in GAS, propose managed backend such as Cloud Run with official verification libraries and restricted service identity, subject to cost and approval.
Server verifies signature, issuer, audience, expiry, nonce/state and replay controls as applicable. Do not use tokeninfo as primary production verifier. Secure sessions, expiry, revocation, logout, CSRF protection where applicable, secure cookie attributes where supported. HTTPS, least scopes, no direct Sheets access from browser, no token logging. Separate dev/staging/prod. Confirm current platform documentation and restrictions during implementation.

## 8. Database — proposed
Restricted Google spreadsheet. Direct spreadsheet access only for authorised custodians; app-admin access does not automatically confer direct Sheet edit rights. Hidden tabs are not security boundaries. Private configuration in appropriate backend store (GAS Script Properties only with trusted editors; secret manager for higher-risk secrets).

| Tab | Purpose |
|---|---|
| USERS | stable user identity, verified email, status |
| ADMIN_USERS | private role configuration or restricted store reference |
| FARMS | farm ID, profile, ownership/link status |
| RESPONSES | response ID, farm ID, metadata, A–F fields |
| FIELD_VISITS | visit ID, farm, officer, date, response, approved notes |
| DRAFTS | draft ID, owner, farm, version, payload, revision, expiry |
| QUESTIONS | version, field ID, section/order, wording, type, unit, required/applicability |
| SETTINGS | non-secret settings and active instrument |
| AUDIT_LOG | event ID, actor, action, record ID, result, timestamp, correlation ID |
| ANALYTICS | aggregates, update time and filters/version |
| DATA_DICTIONARY | ID, label, type, unit, definitions, missing rules, sensitivity |

Metadata: response_id and farm_id UUIDs, respondent_name, respondent_email if needed, submitted_by (server-derived), submitted_by_role, collection_method, visit_date, created_at, updated_at, submitted_at, status, consent_status/version/time, form_version, officer_notes if approved, revision and idempotency key. Server timestamps, ISO storage, Asia/Kuala_Lumpur display. Never use row number as primary key. Preserve original answers and separate analytical values. Child records for repeated cage types. One response per main row.
Validate field IDs, types, units, reasonable ranges, lengths and status transitions. Store literal text safely (RAW or tested equivalent); protect Sheets and CSV formula injection while preserving originals. Locking, revision checks, bounded retry, idempotency and partial failure reconciliation. Sheets is not a fully transactional multi-table database. Paginate/batch reads, apply rate limits and quotas, plan backup/restore and migrations. No private data in URLs or logs.

## 9. Logical API operations
getSession, getSurveyDefinition, saveDraft, getOwnDraft, submitResponse, listOwnResponses, getOwnResponse, adminSearchFarms, adminCreateVisit, adminSubmitAssisted, adminListResponses, adminUpdateResponse, adminAnalytics, adminExport, adminAudit, ownerManageConfig.
Names are provisional. Every protected operation verifies session, role, resource ownership, schema, request size/rate and applicable audit. Actor from session only. Submit is versioned, consent-aware, idempotent and acknowledges only confirmed persistence. Errors: safe code/message/correlationId/retryable; no stack traces. No arbitrary range/query or generic dispatch to sensitive helpers from client.

## 10. Mandatory module security gates
Follow docs/SECURE_DEVELOPMENT.md. Reference OWASP ASVS and relevant cheat sheets; no certification claim. Threat model includes anonymous abuse, identity impersonation, session theft/replay, cross-user access, malicious/compromised accounts, XSS/CSRF, formula injection, exfiltration, quota exhaustion, lost devices, Git leaks and inconsistent records.

| Module | Minimum security gate |
|---|---|
| M01 Foundation | secret/dependency scans, environment separation, repo hygiene |
| M02 Google Authentication | signature/issuer/audience/expiry, replay, session/logout, cross-domain proof of concept |
| M03 User/RBAC | private allowlist, deny unknown roles, record ownership, privilege escalation tests |
| M04 Survey | schema validation, safe text rendering, XSS, consent and version |
| M05 Storage/API | private sharing, authorisation, formula injection, bounds/rates, locks, duplicate/partial failure |
| M06 Field Collection | verified officer, consent, actor/subject separation, duplicate checks |
| M07 Draft/Offline | ownership, account isolation, device loss, expiry, conflicts, safe sync |
| M08 Dashboard | access per request, minimisation, pagination, cross-role tests |
| M09 Analytics/Export | authorised scope, CSV safety, audit, no public raw reports |
| M10 Audit | restricted access, integrity, no token/raw answer logs, retention |
| M11 Deployment | configuration, secrets/dependencies, staging, restoration, incident and rollback review |

Workflow per module: requirements/trust boundaries → implementation → hardening → positive and negative tests using synthetic data → remediation → regression → private evidence → reviewer approval → public-safe commit. Status NOT_STARTED / IN_PROGRESS / SECURITY_TEST_PENDING / BLOCKED / COMPLETE. Failed mandatory checks or unresolved Critical/High findings block completion. Lower risks require documented owner acceptance. N/A requires rationale. Never mark done without evidence.
Common checks: authn/authz, session/token, validation/output encoding, XSS, CSRF where applicable, injection, IDOR, abuse controls, safe errors, audit, least privilege, secret/dependency scan, mobile/browser and regression. Configure protective headers/CSP where supported; document platform limitations. Do not weaken protections for sign-in. Keep detailed findings private. Incident plan: revoke access, disable deployment, rotate secrets, preserve restricted evidence, restore/reconcile, notify authorised stakeholders.

## 11. Repository layout — proposed
- README.md (existing, keep short)
- docs/DEVELOPMENT.md (existing)
- docs/SECURE_DEVELOPMENT.md (existing)
- docs/MASTER_HANDOVER.md (this public edition)
- app/Index.html, Styles.html, Scripts.html, Code.gs, appsscript.json
- assets/images/, assets/icons/, tests/, .gitignore

Remaining application paths proposed, not claimed created. Use placeholder-only configuration examples. Ignore credentials, .env, local configuration, exports, logs and private handover. .gitignore does not protect previously committed files. Review staged diff and use scoped access, small commits and review/PRs where practical. Never alter repository visibility without owner approval.

## 12. Research analytics
Counts by collection method, missing/NA, form version and approved strata; actual live weight, carcass weight, desired and reported market weight; mean/median/range with valid n and comparable units. Paired gap only for comparable measures from same respondent. Distinguish live vs carcass and self-reported vs measured where approved. Qualitative coding with transparent codebook, original answers retained and anonymised excerpts. No representativeness claim without sampling basis. CSV/XLSX with stable IDs, dictionary, access audit and safe export. Consider de-identified analysis view.

## 13. Roadmap and acceptance
1. Inspect repository and current HEAD; M01 foundation security gate.
2. M02 authentication feasibility before selecting runtime; M03 RBAC and negative access tests.
3. Obtain private spreadsheet/folder access from authorised owner, initialise synthetic schema, confirm privacy and development configuration.
4. M04 survey UI with provisional schema; M05 secure storage; mocks where needed, integration regression.
5. M06 assisted field flow; M07 drafts and approved offline features only.
6. M08 dashboard, M09 analytics/export, M10 audit (foundational audit from first write).
7. Research approval of instrument/consent/retention; pilot, refine and freeze version; M11 integrated release review.
Definition of done: functional tests and security gates pass with reviewed evidence, no unresolved Critical/High, regression passes, documentation updated and public diff checked. MVP: six sections navigable; free answers retained; valid self and assisted submissions; unauthorised access denied; reliable receipt; safe retry no duplicate; safe export; no confidential public content; responsive reduced-motion UI.

## 14. Pending decisions and blockers
Private spreadsheet/folder, GAS and OAuth setup not confirmed at baseline. Final questionnaire, sampling, respondent groups, required fields, consent, retention and review policies require research lead approval. Google Sign-In proof of concept and final backend/hosting unresolved. Owner/admin split, export/correction access, direct Sheet access and data custodian need confirmation. Offline/GPS/photos optional only. No confirmed application deployment or actual security tests at baseline. No live collection before approval.

## 15. First response expected from Claude
Return concise understanding, verified repository status, confirmed/proposed/blocked requirements, next module plan and threat model, actual changes/tests if tools allow, exact files/commits, residual risks and required owner actions. If no GitHub access, provide patches and precise steps; do not claim push. Start M01 then auth feasibility. Request private configuration and approved instrument only through an authorised private channel. Do not publish private handover. Security gate mandatory at every module.

End of public-safe master handover.
