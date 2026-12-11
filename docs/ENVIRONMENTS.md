# Environments

Three separate environments. Each is its own Apps Script project with its own private resources. Nothing is shared between them.

| Environment | Purpose | Data | Web app access |
|---|---|---|---|
| dev | Developer work | Synthetic only | `MYSELF` |
| staging | Security and integration tests, pilot rehearsal | Synthetic only | Restricted test accounts |
| prod | Live collection after research approval | Real (restricted) | Decided at M11 release review |

## Rules
- Set Script Property `APP_ENV` to `dev`, `staging` or `prod` in each project. Missing or unknown values fail closed as `unconfigured`.
- Script IDs, spreadsheet/folder IDs, OAuth client details and allowlists are private. Keep them in Script Properties or local git-ignored files, never in this repository.
- Copy `config/clasp.example.json` to a local `.clasp.json` (git-ignored) and set the script ID for the environment you are pushing to. Push to prod only after release approval.
- `.claspignore` limits uploads to `app/` source files.
- Never copy production data into dev or staging.
