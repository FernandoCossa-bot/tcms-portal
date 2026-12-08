# Education broker integration — 9 December 2026

Portal now has an Education launcher that opens the original application and forwards only allowlisted backend operations through Education's verified gateway. The homepage enables the module only when Education reports an approved role. A denied user can check access and obtain the Education identity reference for their module administrator. The module selector exposes Education management only to its administrators (System Owner can still see the complete catalog, without an automatic Education grant).

`core_education_session_context` was installed and validates the live Portal session plus existing account and mandatory-password-change rules. The user's Portal token remains in the Portal frame. It is not sent to the original Education application.

The earlier `education-authorization.mjs` OAuth controller remains inactive. The current broker does not register or use an OAuth client. Future standalone top-level OIDC integration would require a separate reviewed rollout.

Education preserves its local roles and business records. Fernando confirmed its original administrator, but their Portal account creation and explicit identity association remain pending. No module administrator was silently replaced and no extra teacher permissions were granted.

Server and browser simulation checks passed; the hosted grant/revoke test ran inside a rolled-back transaction. Real login, forced password change, module-administrator approval and revocation still require the user's account actions. See the Education repository's `integration/DEPLOYMENT-2026-12-09.md` for full evidence and remaining acceptance steps.
