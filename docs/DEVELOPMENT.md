# Development blueprint — v0.1
Status: Draft; not approved for live data collection.

## Scope
Responsive Malay-language survey with six configurable sections, open-ended text and numeric inputs, previous/next navigation, review and submission confirmation. Instrument wording and required fields must be approved separately by the research lead. No predetermined answer options for research questions. Allow not applicable and unknown where appropriate.

## UI
Mobile-first CSS 3D cards, subtle depth and transitions. Palette: navy #123B78, red #C82032, yellow #F8C542, white #FFFFFF. Accessible contrast, keyboard navigation, large inputs, reduced-motion support. Animated progress and rolling section numbering based on actual completion; loading animation only while work is pending. No misleading counters. No unnecessary delays.

## Architecture
GitHub for source/version control. Proposed runtime: Google Apps Script HTML Service, using google.script.run for submission to server-side functions; private Google Sheets as storage. This avoids cross-origin submission ambiguity. GitHub Pages may be used for a public landing page only. No direct browser access to response sheet.

## Data handling
Stable field IDs, schema version, server timestamp (Asia/Kuala_Lumpur), random response UUID, one row per response. Preserve original free text; numerical values in separate typed fields with clear units. Unknown/not applicable distinct from zero. Validate on server, reject unexpected fields and oversized payloads, protect against spreadsheet formula injection, use locking and idempotency for retries. No raw answers in logs or public endpoints. Restricted spreadsheet and authenticated internal reporting; no public dashboard of raw data. Deployment permissions, consent notice, retention and access reviewed before launch. Do not commit real records, credentials, private identifiers or internal research documents.

## Proposed files
- app/Index.html — survey interface
- app/Code.gs — validation and storage
- app/appsscript.json — manifest
- docs/DEVELOPMENT.md — public-safe technical plan

## Milestones
1. Confirm research instrument and consent wording.
2. Create private response spreadsheet and map stable fields.
3. Implement UI and Apps Script backend.
4. Test mobile, validation, failed submissions, duplicate retries, access controls and reduced motion using synthetic data.
5. Research lead review and pilot.
6. Approved production deployment.

## Acceptance
All six sections navigable; free answers retained during navigation; submit success only after confirmed write; no duplicate rows on retry; invalid or unauthorised read requests denied; no confidential data in repository. Do not collect live responses before approval.
