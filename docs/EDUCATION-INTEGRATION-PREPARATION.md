# Education integration preparation — 2026-12-09

Historical OAuth preparation. For the implemented Portal broker and current status, read [EDUCATION-BROKER-2026-12-09.md](EDUCATION-BROKER-2026-12-09.md).

Status: locally tested controller, not an activated integration. No Portal production changes.

Baseline Portal commit: `59244d8cc0a9a30cbde71210cb0c12384255624a`.

Prepared `js/education-authorization.mjs` and `tests/education-authorization.test.mjs`. The controller checks the current Portal account, `can_enter`, registered client, requested scopes, callback and account switch before approval. It returns a verified redirect for a future authorization page. It never grants Education roles.

Pending Portal implementation: consent page, return routing through login/mandatory password change, server-side live-session eligibility, OAuth-client isolation from other Portal data, verified Education access loader/card and coordinated logout. Do not enable OAuth or expose an Education card merely because the controller tests pass.

Education companion directory: `../education-integration/integration/README.md` relative to the directory containing both isolated repositories. That runbook contains the verified published baseline, original-UI adapter, exact preservation requirements, proposed callback, identity migration plan, deployment sequence and rollback requirements.

Education Supabase project `stzxapveaocuzbidpfng` was `INACTIVE` during this review. Its hosted schema and permissions remain unverified. Need the module owner to reactivate it before server implementation can be reconciled with existing records.

Tests: `node --test tests/education-authorization.test.mjs` (8 simulated cases). Education companion: 7 authentication cases, 124 existing browser checks and 18 new gateway browser checks, all local/fictitious; no hosted account tests.

Existing local Portal documentation changes in the original checkout were not overwritten or included in this isolated clone.
