# Secure development policy

Every module must be designed, implemented, hardened, tested and reviewed before it is marked complete. Security is a release gate, not a final phase. Use OWASP ASVS and relevant cheat sheets as reference material; this is not a certification claim.

## Mandatory gates
- Identify assets, trust boundaries, threats and least-privilege access.
- Verify identity server-side; deny by default; enforce role and record ownership for every operation.
- Validate inputs, encode outputs, prevent stored XSS and spreadsheet/CSV formula injection; bound request sizes and rates.
- Protect sessions, enforce expiry and revocation, protect against CSRF where applicable; never trust client-supplied roles.
- Keep credentials, private access lists, research records and detailed findings outside public Git history. Scan commits and dependencies for secrets and known vulnerabilities.
- Use private data storage, minimal OAuth scopes, encrypted transport, restricted backups and tested restoration.
- Test normal paths and negative cases with synthetic data in staging. Record evidence, severity, remediation and retest results privately.
- Block completion for failed mandatory checks or unresolved critical/high risks. Document other risks and obtain owner approval before release.
- Regression-test previous modules after integration; repeat security review before production.

## Module gates
| Module | Required security checks |
|---|---|
| Authentication | Token signature, issuer, audience, expiry, verified identity, session handling, replay and sign-out |
| Authorisation | Server-side private allowlist, record ownership, privilege escalation and cross-user access tests |
| Survey and drafts | Schema validation, safe text rendering, ownership, consent, versioning and safe draft storage |
| Assisted collection | Authorised officer only, actor/subject separation, audit trail, consent and duplicate handling |
| Offline sync (if approved) | Device data protection, expiry, account isolation, conflict handling and retry idempotency |
| Storage and API | Private sheet, least privilege, input bounds, locking, injection prevention, safe errors and abuse controls |
| Dashboard and export | Authorisation on each request, data minimisation, CSV safety and export audit |
| Deployment | Configuration review, dependency and secret scans, backup/restore, rollback and incident response |

## Definition of done
Functional tests pass; mandatory security tests pass; evidence reviewed; no unresolved critical/high risks; documentation updated; integration regression passed. Status remains incomplete until the gate passes. No real respondent data in testing or public repository. Production deployment requires research owner approval.

## Vulnerability reporting
Report suspected vulnerabilities privately to the project maintainer through an authorised internal channel. Do not publish sensitive findings, credentials or respondent records in public issues.
