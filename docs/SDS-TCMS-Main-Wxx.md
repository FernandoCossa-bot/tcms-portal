# TCMS Shared Software Design Specification

Version: 1.1.0 | 21 December 2026 | Implementation baseline for review | Team and Professor approval pending

Maintainer: Fernando Cossa (費南多), Portal and Integration Manager.
Applies to: the Portal, all four business modules, all their submodules, and supporting HR and administration workspaces.

**Evidence boundary.** This edition describes Portal commit 94df5ba. “Implemented” means present in that revision. “Tested locally” means a repeatable local check passed. “Live acceptance” requires a dated run with the intended account, deployed module version and observed outcome. No new production accounts or business records were created for this review.

## 1. Authority and approval

This revision implements the design direction in the Professor's meeting record dated 28 October 2026 and Fernando's subsequent requirements. It is documentation, not evidence that every requirement is implemented. No code, database, permission or deployment change is authorized by this document alone.

The Professor requires a shared identity, module-owned authorization, common standards and an end-to-end acceptance workflow. Separate databases, preservation of the owners' original applications, the protected System Owner and mandatory first-password change are project decisions confirmed by Fernando. The detailed integration mechanism below is a proposed technical baseline for team approval.

The team must review, revise and approve the draft before treating it as an official standard. Each module owner must then supply this version to their development assistant. Module specifications cannot override it. Wxx is the Professor's filename placeholder; the team must assign the teaching-week label. It does not assert the current teaching week.

## 2. Terminology and scope

| Term | Meaning |
|---|---|
| System | TCMS, the complete Tzu Chi Mozambique System |
| Portal | Shared identity, account lifecycle, sign-in and module entry application |
| Module or subsystem | One business area, with its own application, database and authorization owner |
| Submodule | A functional area within a module; inherits central identity and the module authorization boundary |
| Authentication | Establishing who a user is |
| Authorization | Deciding which operations and records that user may access |
| Application administrator | A person with explicitly assigned application permissions |
| Repository or Supabase collaborator | A development/infrastructure collaborator; this is separate from application authorization |

| Stable catalogue identity | Business area | Notes |
|---|---|---|
| TCMS0 | Portal | Shared entry point |
| TCMS1 | Information Management System (IMS) | Successor display name to Foundation Activities and Charitable Services in the meeting record |
| TCMS2 | Education and Vocational Training | Exact submodule inventory supplied by its owner |
| TCMS3 | Farm Management | Exact submodule inventory supplied by its owner |
| TCMS4 | Logistics and Warehouse Management | Item Movement belongs here; relationship to the earlier transport component must be documented |

HR (Human Resources / Recursos Humanos) and System Administration are supporting Portal workspaces, not an unapproved fifth or sixth business module. These catalogue identities do not mandate renaming existing deployed database objects.

## 3. Mandatory responsibility boundaries

| Responsibility | Portal owner | Module administrator |
|---|---|---|
| Create central identities | System Owner or authorized HR | May request account creation; cannot create separate module credentials |
| Passwords, sign-in and recovery | Portal Auth | Redirect to Portal; never ask for another module password |
| Global account state | Portal | Enforce the resulting global denial |
| Business roles and data scope | Display module-reported results | Define and assign within own module |
| Approve, reject or revoke module access | No ordinary business approval authority solely because of Portal administration | Responsible for own module |
| Business records and files | No central duplication by default | Responsible for storage and access control |
| Global settings | System Owner only | No authority |
| Shared contract | Fernando coordinates team review | Implement and report deviations |

Being a module administrator grants no rights in other modules. HR account creation grants no business access. New ordinary users have no business-module permissions.

Fernando's System Owner account has the explicitly agreed administrative exception in each module. Each module must provision a protected mapping for the exact verified central identity and audit it. This is not automatic elevation based on an email address, browser label or role name. Ordinary module administrators cannot create another System Owner or revoke the protected owner binding. Bootstrap or transfer of this binding is a separately reviewed maintenance procedure.

## 4. Separate databases with a single identity

Each module remains in its owner's Supabase project; the Portal has its own project. No business database is moved to Fernando's project as a prerequisite for integration. Each owner remains responsible for backups, migrations, storage and availability in their project.

The canonical identity is the pair `(identity_issuer, portal_user_id)`. The issuer identifies the trusted Portal Auth service; the user ID is its immutable UUID. Email is mutable display/contact information and must not be the authorization key. Local membership rows reference this identity logically: there is no cross-project PostgreSQL foreign key.

New integrated users do not need local module Auth accounts, passwords or registration. A module may maintain a non-credential membership/profile row. Existing local credentials and historical records must be inventoried and migrated through an approved plan. Legacy sign-in cannot remain a bypass around global suspension or module authorization in the accepted integrated release. Do not delete legacy data or identities simply to satisfy the design.

```mermaid
flowchart LR
 U[User] --> P[Portal sign in]
 P --> A[Central Supabase Auth]
 P --> C[(Portal database)]
 P --> M[Original module application]
 M --> G[Module integration gateway]
 G --> V[Portal identity and account validation]
 V --> A
 V --> C
 G --> R[Module permission and business functions]
 R --> D[(Module owner's database)]
 R --> S[Module private file storage]
```

## 5. Single login and integration contract

The user supplies credentials only to the Portal. Opening an approved module must open the owner's original application without a second login, preserving its layout, styles, forms and operating workflow. Replacing it with a new Portal-hosted business interface does not satisfy acceptance.

Separate Supabase projects do not automatically share authentication. Proposed baseline: a module-owned server gateway validates the Portal session against the trusted Portal Auth service and current Portal access context, then applies local module authorization. Do not treat decoding a token or copying its user ID as verification.

The browser-to-gateway transport must be recorded for each module before activation. A Portal session broker using exact-origin and exact-window messaging is permitted as a transitional adapter. It must bind to the initial user, forward only supported operations, never expose refresh tokens to the module and stop after account switching. For the current Item Movement adapter, the original owner application is embedded in the Portal frame and opens automatically after authorization; no extra launch button or separate broker tab is required. The parent Portal page must remain available for its message broker. Older separate-window adapters must disclose their tab dependency until migrated. A later server-managed handoff/session design requires a reviewed contract and replay, expiry and logout tests; it is not assumed implemented.

Requirements for every protected request:

1. Validate the credential with the trusted issuer, including validity and expiry; derive the actor server-side.
2. Check active Portal account, completed first-password change and global access state. System Owner is the sole agreed global-lock exception.
3. Check active local membership, permission, submodule and record scope.
4. Validate input and concurrency controls; execute the approved function.
5. Return minimum necessary data and record an audit event where appropriate.

User IDs, roles, email or permission flags in caller input cannot establish the actor's authority. Origin checks are an additional boundary, not authentication. Central outages must block protected operations with a service-unavailable result, not report that the user has been rejected.

The first accepted version checks current central and local authorization for every protected operation. Card-state caches are display-only. Revocation or suspension takes effect on the next protected request after the decision commits. Changing this rule to cached authorization requires an explicit, bounded stale-access policy approved by the team.

### 5.1 Logical interfaces

These are contract capabilities, not claims that these endpoint names already exist. Every module supplies a mapping to actual endpoints and function signatures.

| Capability | Essential result or input |
|---|---|
| Identity context | Verified issuer, user ID, account state, password-change requirement, global access decision |
| Module access status | Stable module code, membership state, effective permissions, decision version, checked time |
| Request access | Optional reason; requester derived from verified session; duplicate requests handled idempotently |
| Review queue | Module-admin-only minimum identity details and current request version |
| Decide access | Target central identity, decision, role/scope, reason and expected version; actor derived server-side |
| Execute business operation | Allowlisted operation and validated payload, never arbitrary SQL or function forwarding |
| Health | Contract version and availability without exposing private records or secrets |

Responses distinguish `UNAUTHENTICATED`, `PASSWORD_CHANGE_REQUIRED`, `ACCOUNT_DISABLED`, `GLOBAL_LOCKED`, `ACCESS_PENDING`, `ACCESS_DENIED`, `VALIDATION_ERROR`, `CONFLICT` and `SERVICE_UNAVAILABLE`. Use standard HTTP status semantics and a correlation ID; do not return stack traces or credentials. Unauthenticated requests return 401, authenticated denials 403, conflicts 409 and dependency outages 503. Successful access-status queries may return a denied/pending state without being transport errors.

## 6. Module and submodule authorization

Common membership lifecycle: none → pending → approved or rejected; approved → suspended or revoked. A new review may restore access only through an authorized decision. Rejection never creates an active membership. Concurrent decisions must detect stale versions and audit changes atomically.

Permissions use explicit capabilities such as `logistics.items.read`, `logistics.movements.create` and `ims.activities.approve`. These are examples, not imposed business role names. Each owner must define a role-to-permission matrix and data scope. Numeric levels are not assumed comparable across modules.

Submodule access requires active parent-module access AND an explicit permitted capability; access to one submodule does not imply all siblings. A parent-module suspension blocks its submodules. Delegation of submodule administration must be explicit and cannot grant capabilities beyond the grantor's allowed delegation scope. No user can approve their own elevation. Module administrators may manage memberships within their module but not the protected owner binding.

The catalogue may display all four modules to authenticated users, with distinct states for not integrated, unavailable, not authorized, pending, rejected, suspended and available. Visible cards do not authorize operations. Server controls must reject direct URLs, forged requests and access to another user's records.

## 7. Data and security standards

Enable RLS (Row Level Security / Segurança ao Nível das Linhas) on exposed tables. Business access uses reviewed RPCs (Remote Procedure Calls / Chamadas de Procedimentos Remotos) or a gateway invoking those functions. No raw SQL in browser HTML, CSS or JavaScript. Auth and authorized file transfers use the appropriate service APIs.

Privileged service credentials stay in server-side secrets. A service-role gateway can bypass RLS; therefore RLS alone does not prove its safety. Restrict privileged function execution, verify actor and operation before dispatch and test the gateway and direct database paths independently. Fix function search paths and avoid dynamic arbitrary SQL. Public clients contain only approved public configuration. Never share project signing secrets to make separate projects trust each other.

Use UUIDs for central identity references; timestamps in UTC with explicit Mozambique-time presentation where appropriate; foreign keys within a database; uniqueness and validation constraints for business invariants. Use transactions for multi-step business changes. New naming proposal: lowercase snake_case, documented module prefixes and versioned migrations. Preserve deployed naming through documented compatibility mappings rather than mass renaming.

Files remain under module ownership. Private files require permission checks for upload and download; signed links have short documented expiry. Revocation tests must consider already-issued links. Use file type/size limits and object-level authorization. Permanent deletion, retention periods and backup schedules need owner-approved policies; archive/restore remains the IMS scope currently agreed.

Audit events record actor issuer/ID, target, module/submodule, action, result, reason, timestamp, correlation ID and relevant version. Do not log passwords, tokens or complete sensitive payloads. Ordinary users cannot rewrite audit records. Retention and authorized audit readers must be specified by each owner before operational acceptance.

## 8. Interface and development standards

Preserve each original business application's UI/UX (User Interface/User Experience / Interface e Experiência do Utilizador). Shared standards cover understandable labels, keyboard access, errors, confirmation, identity display and return-to-Portal behavior, not mandatory replacement layouts. Agree any visual changes with the module owner. Portal supports EN, PT and Traditional Chinese (中文), plus light/dark/system appearance. Modules declare supported languages and theme behavior; integration must not silently remove existing choices.

Use Save for persistence, Submit for workflow decisions, Cancel to abandon edits and Back to Portal for navigation. Show text alongside status colors, keep validation near fields, preserve input on failures and prevent accidental duplicate submissions. A module return action is not global logout; the label must say so. Global Sign out invalidates the Portal session and prevents subsequent protected module operations under the revocation contract.

Each repository has a responsible maintainer. Fernando has access for integration; colleagues do not automatically receive access to one another's repositories. Access to source is distinct from write/deploy permissions. Proposed workflow: feature branches, focused commits, pull requests reviewed by the owner, passing checks before merge, tagged release/commit evidence and migration/deployment order. Urgent exceptions must be documented. Do not commit secrets, production exports or personal test data.

### 8.1 Visual specification scope and adoption

This section defines the Portal visual baseline and the shared usability requirements for all modules. It responds to Fernando's request of 2 December 2026 for complete visual specifications and appropriately sized text. These detailed values are project decisions, not quotations from the Professor. Exact Portal theme colours below were inspected in `css/styles.css` on that date. Typography, state tokens and component measurements marked as targets require implementation review; this document does not claim that all existing screens already comply.

The Portal and new shared components must use these targets. Original module applications retain their business layouts and workflows. Each owner documents equivalent tokens and any exception in the module SDS, while meeting readability, navigation and accessibility requirements. Item Movement retains the separately authorized redesign exception. Updating this SDS does not itself change application code, permissions or deployments.

### 8.2 Colour palette and theme states

Use semantic CSS (Cascading Style Sheets / Folhas de Estilo em Cascata) variables, not unrelated colour values in individual components. System appearance follows the operating-system preference unless the user chooses Light or Dark. Persist the explicit preference and apply it before content paints. Theme changes must not reload forms or change authorization.

| Token / purpose | Light theme | Dark theme | Status |
|---|---|---|---|
| Canvas | `#F2F6FA` | `#071725` | Current Portal baseline |
| Surface / card | `#FFFFFF` | `#173044` | Current baseline |
| Soft surface | `#EDF3F9` | `#183347` | Current baseline |
| Primary text | `#132E49` | `#F0F6FC` | Current baseline |
| Secondary text | `#536A80` | `#B3CADB` | Current baseline |
| Decorative divider | `#DCE5EE` | `#446075` | Current baseline; not sufficient by itself to identify a control |
| Existing control border | `#A8BACB` | `#648195` | Observed, not a contrast-conformance claim |
| Target control border | `#536A80` | `#B3CADB` | Target for essential input boundaries |
| Primary action background | `#1763BD` (blue) | `#78DDB0` (green) | Current baseline and required theme rule |
| Primary action text | `#FFFFFF` | `#082B22` | Current baseline |
| Hover action background | `#1456A5` | `#67C99D` | Target |
| Pressed action background | `#104987` | `#55B68A` | Target |
| Focus indicator | `#1763BD` | `#78DDB0` | Target; use outer ring on contrasting surface |
| Success text / background | `#147A62` / `#E8F5EF` | `#89E1BA` / `#123B30` | Text baseline, paired background target |
| Warning text / background | `#854D0E` / `#FFF7DB` | `#FDE68A` / `#42351C` | Target |
| Error text / background | `#B42318` / `#FFF1F0` | `#FFB4AC` / `#452727` | Text baseline, paired background target |
| Information text / background | `#174A78` / `#EAF2FB` | `#BFDBFE` / `#17334D` | Target |
| Disabled text / background | `#536A80` / `#E2E8F0` | `#B3CADB` / `#263D50` | Target; native disabled behavior required |

All enabled action buttons use the blue family in Light mode and green family in Dark mode. Secondary actions may be outlined with that theme colour and a transparent/surface background. Destructive actions keep the theme button palette but use explicit action wording, a warning icon, and confirmation with error-colour message text. Never use red/green alone to convey meaning. Disabled controls use the neutral pair and cannot execute actions. Active language/theme options use the primary pair and an accessible selected state.

Treat translucent surfaces as progressive enhancement: use a solid surface fallback, and measure contrast against the actual composited background. Do not place essential text over variable imagery. Theme colours are not permission indicators by themselves. Status labels must explicitly distinguish Available, Pending approval, Not authorized, Suspended, Not integrated and Temporarily unavailable.

### 8.3 Typography and readable sizing

Use a system sans-serif family: `"Segoe UI", Arial, "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif`. For `lang="zh-Hant"`, prioritize `"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Segoe UI", sans-serif`. Use local fallbacks if a font is unavailable. Do not require a remote font download for readability. Code/technical identifiers may use `ui-monospace, Consolas, monospace` at the same readable size.

Set the root font size to `100%`, respecting browser preferences. The equivalents below assume the default 16 CSS px root; use `rem` in implementation. Do not lock the root to pixels or disable zoom. Use regular upright text, weight 400 for body, 600 for labels/actions and 700 for headings. Avoid thin weights, long italic passages, excessive bold, and uppercase paragraphs. Chinese text uses normal letter spacing; Latin headings may use at most `-0.02em` tracking.

| Role | Mobile target | Desktop target | Line height / weight |
|---|---|---|---|
| Body, descriptions, ordinary table cells | 1rem (16px) | 1rem (16px), up to 1.125rem (18px) for reading pages | 1.5–1.6 / 400 |
| Inputs, selects, buttons, navigation | 1rem (16px) | 1rem (16px) | 1.4–1.5 / 400 inputs, 600 actions |
| Labels | 1rem (16px) | 1rem (16px) | 1.4 / 600 |
| Helper text, metadata, footer | 0.875rem (14px) | 0.875rem (14px) | 1.5 / 400 |
| H1 page title | 1.75rem (28px) | Up to 2.5rem (40px) | 1.2–1.3 / 700 |
| H2 section title | 1.375rem (22px) | Up to 1.75rem (28px) | 1.3 / 700 |
| H3 / module card title | 1.125rem (18px) | Up to 1.375rem (22px) | 1.35 / 600–700 |
| Brand name | 1.5rem (24px) | Up to 1.875rem (30px) | 1.2 / 700 |
| Important summary value | 1.5rem (24px) | Up to 2rem (32px) | 1.25 / 700 |

Use bounded responsive sizing, for example H1 `clamp(1.75rem, 1.25rem + 2vw, 2.5rem)` and H2 `clamp(1.375rem, 1.125rem + 1vw, 1.75rem)`. Never use viewport units alone. The limits apply at normal browser settings, not as caps on user zoom. Chinese body text uses line height 1.6–1.75 when needed for legibility. Essential instructions, validation and task data stay at 16px equivalent; do not shrink them to make a layout fit. Compact tables may use 14px only for secondary metadata, not primary task values.

Long titles wrap naturally. Increase component height, stack columns or shorten wording before reducing type. Avoid fixed-height text boxes, clipped labels, and forced ellipsis for important content. Use approximately 45–75 Latin characters or 25–40 Chinese characters per reading line where practical. Existing Portal styles include smaller metadata and larger homepage headings; these are identified gaps, not approved exceptions to this target scale.

### 8.4 Layout, spacing and responsive behavior

Use a spacing scale of 4, 8, 12, 16, 24, 32 and 48px, expressed in rem. Default related-field gap is 16px, card gap 24px and section gap 32px. Main content is centred with a maximum width of 1180px; wide administration tables may use 1280px. Reading/forms normally use 640–760px. Use 16–18px mobile outer padding and 24–32px desktop padding. Card padding is 20–24px mobile and 24–32px desktop.

Target breakpoints: compact below 40rem (640px), medium from 40rem to below 64rem (1024px), wide at 64rem and above. These are normalization targets; current CSS has additional 650/900/950px rules to reconcile. Use content fit as the final criterion. Main module cards use one column on compact screens and two when each card remains at least 280px wide. Logistics uses one, two or three columns only when the available width supports readable cards. Forms use one column on compact screens and at most two on wider screens. Do not compress label text or control targets.

Headers wrap without overlap. Provide a compact menu rather than hiding essential navigation. At 320 CSS px, the page must reflow without whole-page horizontal scrolling. Wide data tables may scroll within a labelled region. At 200% text size and browser zoom up to 400%, controls and content remain reachable. Use auto height, `minmax(0, 1fr)` grids and safe word wrapping for long email addresses and identifiers.

### 8.5 Buttons, links and interactive states

Buttons have a minimum 44px height and 44px target width, 12px vertical / 20px horizontal padding, a 10px radius, 1px border and an 8px icon-to-text gap. Allow automatic height for wrapped labels. Icon-only controls use 44×44px minimum targets, 20–24px icons and an accessible translated name. Use one primary action per form/task group; distinguish secondary and destructive actions through labels and hierarchy.

Define default, hover, pressed, keyboard-focus, selected, disabled and loading states. Loading retains the action label and width, announces progress and blocks duplicate submission. Focus uses a visible 3px ring with a 3px offset, unobscured by sticky headers. Hover is enhancement only. Use 120–180ms colour transitions; avoid layout shifts and respect reduced-motion preferences.

Navigation actions such as Back to Portal, Homepage and Open module use styled links with the same target dimensions. Use native links for navigation and native buttons for actions. Ordinary inline document/help links remain recognizable with underlining; do not turn every paragraph link into a large button. Brand navigation returns authenticated users to the module homepage, subject to the password-change guard, and unauthenticated users to sign-in. Never navigate into protected content merely because a logo was clicked.

### 8.6 Forms, validation and confirmations

Inputs/selects have a minimum 44px height, 12px padding, 10px radius, surface background and the target control border. Textareas have at least 120px initial height and resize vertically. Checkboxes/radios may have 20px visible marks but need a labelled 44px interaction target. Group related fields using fieldset/legend. Place persistent labels above controls, helper text below, and required indicators with a textual explanation. Placeholders never replace labels.

Errors use an icon and readable message near the field, with an accessible relationship to that field. After failed submission, focus an error summary or first invalid field as appropriate; preserve valid input. Include empty, loading, success, conflict, permission-denied and service-unavailable states. Explain recovery actions without exposing private technical details. Never treat a network failure as approval or rejection. Allow password managers and paste in password fields.

Confirm destructive actions and permission changes with the target record/person, effect and explicit action label. Dialogs fit within the viewport, support keyboard navigation and Escape where cancellation is safe, manage focus and restore it to the invoking control. Do not add permanent deletion where the module only authorizes archive/restore.

### 8.7 Cards, tables, shared controls and navigation

Cards use a 20px radius, 1px decorative border and solid surface fallback. Optional shadow: light `0 10px 28px #09294709`, dark `0 12px 36px #00000022`. Shadows are decorative, not the sole boundary of an essential control. Standard control radius is 10px and dialog radius 16px. Use consistent 20–24px action icons and 32–48px decorative module icons; meaningful icons have labels or accessible names.

Module cards show the module name, brief purpose, explicit access status and one clear entry action. Avoid nested interactive elements inside a linked card. Unavailable cards retain readable contrast rather than dimming the entire card with opacity. Show administrative entries only to authorized users, while enforcing authority on the server. Breadcrumbs identify Portal, parent module and current submodule; returning to Logistics is distinct from global sign-out.

Tables have semantic headers, 12px cell padding, at least 44px actionable rows, readable numeric alignment and explicit sort/filter/pagination labels. Keep primary data at body size. Use a scroll region or alternate small-screen representation instead of shrinking text. Announce empty and loading results and distinguish an empty result from a failed request.

Shared header controls include EN / PT / 中文 with full accessible names, Light / Dark / System selection, account identity and clearly labelled sign-out. Indicate selection with text/shape and an accessible selected state. Persist preferences without changing account permissions. Embedded original applications must receive agreed theme/language preferences through their integration contract rather than assuming styles cross application boundaries. Each owner records unsupported preferences and tests fallbacks.

### 8.8 Accessibility and localization acceptance

Accessibility target: WCAG (Web Content Accessibility Guidelines / Diretrizes de Acessibilidade para Conteúdo Web) 2.2 Level AA. This is a target, not a conformance claim. Verify normal text contrast at least 4.5:1 and essential control/state graphics at least 3:1 against adjacent colours. The project chooses minimum 44px control targets. Test keyboard operation, visible focus, reflow and meaningful labels. Reference: [W3C WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/).

Use semantic headings in order, a skip-to-main-content link, accessible status announcements and properly labelled dialogs. Respect reduced motion and browser text preferences. Avoid timed messages as the only record of an error. Do not use icons, location or colour as the only instruction. Test screen-reader names for brand, language, theme, navigation and permission controls.

Use translation keys for user-facing strings, including validation, loading states, dialog actions and accessible names. Set document language to `en`, `pt` or `zh-Hant`; do not substitute Simplified Chinese for Traditional Chinese. Format dates and numbers for the selected locale and show the relevant time zone. Allow Portuguese expansion and Chinese wrapping without reducing font size. Theme/language changes must preserve unsaved input and authentication state.

### 8.9 Visual acceptance checklist and maintenance

Record environment, browser, viewport, language, theme, account role, commit and screenshot/evidence. Run each case on the Portal and on each module's declared equivalent implementation. Mark Not tested rather than assuming a pass.

| ID | Required visual/usability check |
|---|---|
| V01 | Light actions are blue and Dark actions green; text and control contrast pass against actual surfaces |
| V02 | Typography follows the role scale; primary text is readable without tiny metadata being used for task content |
| V03 | EN, PT and zh-Hant render with complete labels, no clipped headings, missing glyphs or overlapping actions |
| V04 | 320, 375, 768, 1024 and 1440px viewports reflow; 200% text and 400% zoom preserve access to all actions |
| V05 | Keyboard focus, skip link, dialogs, menus and selected states work without a mouse |
| V06 | Default, hover, pressed, disabled, loading, empty, error and success states remain distinguishable |
| V07 | Form validation preserves input; long values and translations wrap without shrinking the type |
| V08 | Home/Back/Sign out have distinct behavior; shared preferences do not alter authentication or permissions |
| V09 | Module owner confirms workflow preservation and documents visual exceptions, including embedded-app fallbacks |
| V10 | Screen-reader labels/statuses, reduced motion and browser font preferences receive explicit checks |

Fernando maintains the shared token table and Portal baseline. Each module owner supplies an equivalent-style mapping and test evidence. Changes to shared values require a documented version change and review of affected components. Visual improvements never substitute for server permission tests. Current CSS colours are observed facts; adoption of the target sizes, states and component measurements remains pending implementation and team review.


## 9. Handover and operation

Each owner supplies repository and live URLs, project reference, authorized collaboration, current commit, module SDS, submodule inventory, schema/migrations, actual function contracts, permission matrix, legacy-login plan, synthetic test accounts/data, test evidence, deployment order, rollback/restore plan and support contact. Secrets are configured through authorized server settings, never handover documents.

Fernando supplies central identity/context semantics, catalogue and navigation contract, permitted Portal origins, common error/version conventions and integration tests. Owners configure and verify their gateways and memberships. Both sides sign acceptance; a shared database is not a prerequisite.

Deploy additive compatibility changes first, verify backups before migrations and preserve historical identifiers. A module outage must not prevent entry to other healthy modules. Use request timeouts, bounded retries for safe reads and idempotency for retries of writes. Monitor health and correlate errors across projects. Rollback must preserve committed business data, not assume that reverting frontend code reverses a database migration.

## 10. Acceptance matrix

All entries below are required test cases, not reported passes. Record environment, date, commit, actor role, expected/actual result and evidence.

| ID | Test and required result |
|---|---|
| C01 | HR/Owner creates a central identity; first login and mandatory password change succeed |
| C02 | Fresh ordinary account cannot enter any of the four modules or call their protected functions |
| C03 | Module administrator assigns a role; only that module becomes available in Portal |
| C04 | Entry opens the original application with no module password or registration |
| C05 | Allowed read and write work; forbidden administration and out-of-scope records are denied |
| C06 | Other modules and unauthorized submodules remain blocked |
| C07 | Revoke membership or change role; next request uses the new decision |
| C08 | Suspend central account or enable global lock; modules deny access, with only the Owner lock exception |
| C09 | Expired/forged/wrong-issuer token, forged actor, direct database call and stale decision are denied |
| C10 | Sign out or switch Portal accounts; old module context cannot keep operating |
| C11 | Central or module outage produces a clear unavailable state without accidental grants |
| C12 | Protected files and links follow the documented access and expiry rules |
| C13 | Existing business records and original UI remain preserved after integration |
| C14 | Public build and repository changes contain no secrets; browser assets contain no SQL |

## 11. Approval and open decisions

Confirmed project direction: single Portal login; separate module databases; local authorization; preserved original applications. Team ratification remains required for the detailed shared standard.

Resolve before release: role matrices and submodule inventory per owner; exact gateway contracts and transport; migration of legacy logins; secure account recovery; audit retention, backups and recovery objectives; operational support and final week label. These are explicit decisions, not permission to leave access checks optional.

Approval record: Fernando ___; TCMS1 owner ___; TCMS2 owner ___; TCMS3 owner ___; TCMS4 owner ___; Professor review ___; approved version/date ___.

## 12. Glossary and sources

SDS: Software Design Specification / Especificação de Desenho do Software. Auth: Authentication / Autenticação. HR: Human Resources / Recursos Humanos. UUID: Universally Unique Identifier / Identificador Universalmente Único. JWT: JSON Web Token / Token Web em JSON. API: Application Programming Interface / Interface de Programação de Aplicações. SQL: Structured Query Language / Linguagem de Consulta Estruturada. PR: Pull Request / Pedido de Integração de Alterações. SSO: Single Sign-On / Autenticação Única; this document requires the user experience, not a claim that enterprise SAML SSO is configured.

Primary project source: 20261028 TCMS_Project_Meeting_Record_English_First.pdf, pages 1–5; user decisions in this conversation through 11 November 2026. The meeting record uses SDS without defining its expansion; the expansion above is the proposed project convention.

Technical references: [Supabase JWT documentation](https://supabase.com/docs/guides/auth/jwts) for token validation; [Supabase RLS documentation](https://supabase.com/docs/guides/database/postgres/row-level-security) for row policies and privileged-service limitations. The cross-project architecture is a project design proposal, not a claim of automatic Supabase federation.

Revision 0.2.0 replaces conflicting architectural guidance in the earlier draft only after approval. The previous W01 files remain unchanged as history.


## Logistics submodule amendment of 11 November 2026

Fernando approved three TCMS4 submodules: Transportation, Item Movement (Warehouse), and Procurement. Each has its own explicit permissions; an approved Warehouse role does not grant Transportation or Procurement. The Logistics landing page is navigation, not an authorization grant.

Transportation reuses the existing fleet/request functions. Item Movement remains in the module owner's original application and database; Fernando expressly authorized its visual redesign on this date, superseding the earlier requirement to preserve its exact appearance for this submodule only. Its existing business operations and authorization checks remain in place. Other modules retain their original interfaces.

Procurement opens the original application through a dedicated Portal launcher. Final live role and business acceptance remains pending.

Acceptance additions: independent Transportation/Warehouse eligibility; direct-route guards; independent Procurement access and outage states; Warehouse original RPC/role gates preserved; single Portal entry; responsive light/dark design and EN/PT/Traditional Chinese presentation. Backend localization and full interactive role tests must be recorded separately.


## 13. Cross-module implementation baseline

The [Portal SDS](SDS-TCMS0-Portal-Wxx.md) records the actual routes, controls and test evidence. This edition replaces v1.0.0. Where the design in sections 1–12 describes a target, the table below determines current delivery status.

| Area | Implemented in the Portal | Evidence required for acceptance |
|---|---|---|
| TCMS0 • Portal | Central sign-in, HR provisioning, password recovery, first-login change, module assignment, management designation and scoped administration | Run a new employee through delivery, sign-in, recovery and revocation. Confirm no business rights at creation. |
| TCMS1 • IMS | Original application handoff, access review, records, attendance, files and assistant integration | Compare viewer and operator actions. Cancel an assistant proposal and confirm zero writes. Confirm one authorized action once, then verify the audit entry. |
| TCMS2 • Education | Original training application connected through the Education adapter. Local roles govern operations. | Show an approved trainee or staff account, denied administration and withdrawal of access. Reconcile pre-existing identities and attendance records. |
| TCMS3 • Mecuzi Farm | GitHub Pages handoff and Farm gateway for membership, production points, fields and report reads | Firmino verifies a known point against Farm records. Test pending, denied and approved users. Report creation and review writes remain outside accepted scope. |
| TCMS4 • Logistics | Transportation uses the Portal backend. Item Movement uses the Inventory backend and warehouse adapter. Procurement connects to the dedicated Procurement gateway. | Demonstrate independent access, warehouse isolation and approval limits. Verify the purchase-to-receipt boundary. |

### C15–C18 • Decisions and checks across modules

- **C15 — Top Management.** The Portal can designate a viewer across supported business areas. Each module must enforce the view scope. A separate local grant is required to edit. Validate sensitive fields, exports, approvals and loss of designation independently. The team must sign off the per-module matrix.
- **C16 — Scope.** Keep four business areas this phase. Education must identify shared people across school and vocational training. Farm must document the Agriculture Department and Production Unit boundary with Mozambique staff. Finance remains a future proposal. HR currently covers account administration.
- **C17 — Integration.** For each module compare the same approved, pending and revoked identities through Portal launch and a direct link. Require a valid session and server authorization in both paths. Record failures separately from missing roles.
- **C18 — Change control.** Owners decide internal workflows. Record any change to shared identity, navigation, data or permissions with affected owners, decision, date and test evidence before adoption.

## 14. Professor’s review checklist

Each owner derives a module SDS from their running application, listing screens, names, fields, local roles, operations and exceptions. Fernando compares the five specifications including TCMS0, resolves conflicts with the team and updates the common rules. Each owner then references this version and documents any approved exceptions. A layout may vary when the workflow requires it.

| Deliverable | Completion evidence | Responsible |
|---|---|---|
| Visual consistency | Check the TCMS brand and home link, heading sizes, labels, action colours and focus states against section 8 on each entry page and one detail form per module. Attach light and dark screenshots. | Each owner |
| Languages and mobile | Repeat one workflow in EN, PT and Traditional Chinese at 360px and desktop width. Record clipping, missing translations, untranslated errors and keyboard issues. Resolve or list exceptions. | Each owner |
| Weekly progress | Report a named screen or operation, expected result, actual result, blocker, owner and next checkpoint. Rotate presenters. | Team |
| SOP §7.3 proposal | Each of the five contributors submits a module slide deck next week using one template. Fernando combines the decks for the 25 December presentation and routes them to the supervisors for review. | Team and Fernando |

Suggested SOP topics are concept, working title, background, needs, expected outcomes, resources, timetable, responsibilities, current progress, and risks with mitigations. Select relevant topics for each contribution. Record the difference between demonstrated functionality and planned work.

## 15. Logistics and identity standards • v1.1.0

### Purchasing and inventory
Procurement and Warehouse share an owner-managed Supabase project. Each has a separate gateway and permissions. Transportation remains independent. The Portal identifies the employee and the Procurement server decides which actions the employee may take. The shared Charity Director must refer to one verified Portal UUID. Confirm the nationwide appointment with the module owner before accepting the workflow.

| Actor | Acceptance scenario |
|---|---|
| Employee without a grant | Request Procurement access without reading protected requisitions. |
| Coordinator | Submit a material request, inspect the response and submit a requisition against a valid quotation. |
| Procurement Manager | Review the request, supply a PDF or image quotation, respond and process an authorized order. |
| Charity Director | Approve or reject the submitted requisition. Test province scope and self-approval restrictions. |
| Viewer and Top Management | Check permitted reads and denied writes. Confirm export rights separately. |
| Procurement administrator | Assign and revoke local roles. Verify that Warehouse rights do not change. |

The live administrator dashboard, single sign-on and Procurement permissions filter were verified read-only. Treat the matrix as a test plan for individual roles. Check expired quotations, file authorization, purchased-material lists, deadlines and in-app notifications. Placing an order or recording a purchase must leave inventory unchanged. Warehouse staff confirm physical receipt in a separate transaction.

### Brand placement
Use the supplied blue emblem on light Portal headers and the green emblem on dark headers, including system-theme changes. Preserve proportions and a readable contrast surface. The emblem and TCMS text form one home link. Use the Foundation emblem in the desktop sign-in story and the compact header on phones. Check 360px and desktop layouts, both themes and all three Portal languages. Independently published applications retain their own headers until each owner adopts the shared standard.
