# UStack Project Log

A step-by-step record of product, engineering, security, and launch-readiness changes made to UStack. Update this file whenever a project change is completed.

## Project Overview

UStack is a custodial Bitcoin savings application with:

- Web app built with React, TanStack Start, Vite, and TailwindCSS
- Native mobile app built with Expo and React Native
- Shared PostgreSQL database and server API
- OTP email authentication
- Blink Lightning custody and Lipila mobile-money payments
- Savings vaults, withdrawals, notifications, and price protection

## Working Rules

1. Record each meaningful change under the next numbered step.
2. Document web and mobile impact separately when they differ.
3. Record database migrations and required environment variables.
4. Record validation commands and their result.
5. Keep unresolved risks in the Open Items section until they are handled.

## Completed Steps

### Step 1 - Disable Fake Money in Production

Status: Completed before this log was created.

- Production startup requires live database, JWT, Resend, Blink, and webhook configuration.
- Payment mocks are disabled in production.
- Missing Lipila or reserve configuration fails those payment rails instead of crediting mock balances.
- Local development can still use mocks when explicitly allowed.

### Step 2 - Honest Custody and Product Copy

Status: Completed before this log was created.

- Product copy no longer describes UStack as non-custodial.
- UStack is documented as custodial: customer Bitcoin is held in Blink wallets controlled by UStack.
- Signup copy no longer promises that KYC will never be required.

### Step 3 - Legal Pages and Branding

Status: Completed before this log was created.

- Web legal pages exist at `/privacy` and `/terms`.
- Mobile legal pages are available from the Profile tab.
- Site title and product references use UStack instead of the original template branding.
- Support uses `support@ustack.site`, matching the sending domain.

### Step 4 - OTP Security

Status: Completed before this log was created.

- OTP values use cryptographically secure random generation through `crypto.randomInt`.
- Five failed code attempts burn the OTP.
- The behavior applies to web and mobile login flows.

### Step 5 - Host and Deployment Hardening

Status: Completed before this log was created.

- PostgreSQL is bound to `127.0.0.1` in Docker Compose.
- `ADMIN_TOKEN` is supported by Compose configuration.
- Production mobile API CORS is restricted instead of using `*`.
- Mobile tokens use secure device storage.

### Step 6 - Money Safety and Account Controls

Status: Completed on 2026-08-27.

#### Withdrawal limits

- Added a shared server-side withdrawal policy for Lightning, on-chain, and web mobile-money withdrawals.
- Per-transaction limit is configured with `MAX_WITHDRAWAL_SATS`.
- Daily limit is configured with `DAILY_WITHDRAWAL_LIMIT_SATS`.
- Default values are 1,000,000 sats per transaction and 2,000,000 sats per day.
- Limits are enforced before funds are debited.

#### Treasury auto-swap kill switch

- Added `treasury_state.auto_swap_enabled`.
- The database default is `false`.
- Automatic protection and recovery swaps do nothing while the switch is disabled.
- Pending protection/recovery actions are cleared when disabled.
- Added authenticated admin endpoint:

```text
PUT /api/treasury-control
Authorization: Bearer <ADMIN_TOKEN>
Body: { "enabled": true | false }
```

- Treasury status reports the current `auto_swap_enabled` state.

#### Account deletion

- Added account deletion for web and mobile.
- Deletion is transactional and removes the user only when the total wallet and vault balance is zero.
- Funded accounts receive an actionable error requiring the balance to be withdrawn first.
- User sessions and user-owned records are removed through the existing database cascade rules.

#### Files added or changed

- `migrations/002_money_safety.sql`
- `src/lib/api/withdrawal-policy.server.ts`
- `src/lib/api/auth.functions.ts`
- `src/lib/api/lightning.functions.ts`
- `src/lib/api/mobile-rest.server.ts`
- `src/lib/api/protection.service.ts`
- `src/lib/api/treasury.server.ts`
- `src/lib/api/treasury-api.server.ts`
- `src/components/ustack/screens/ProfileScreen.tsx`
- `mobile/lib/api.ts`
- `mobile/app/(tabs)/profile.tsx`
- `.env.example`

#### Validation

- `npm run build`: passed.
- Existing route-generation warnings remain for API files that are handled directly by `src/server.ts`.
- Mobile TypeScript validation still reports existing Expo dependency and configuration errors that predate this step.

### Step 7 - Remove Legacy Mobile Wrapper References

Status: Completed on 2026-08-27.

- Confirmed there are no legacy mobile-wrapper runtime imports, configuration files, direct dependencies, or scripts.
- Removed obsolete mobile-wrapper wording from the project overview, platform utilities, and Play Store checklist.
- Replaced old mobile build guidance with Expo and EAS React Native commands.
- Deleted the obsolete Android build agent note.
- Removed the unused optional peer metadata from the root lockfiles.

Validation:

- Repository source and documentation search found no legacy mobile-wrapper usage.
- `npm run build`: passed.

### Step 8 - Threshold-Based Identity Verification

Status: Completed on 2026-08-27.

- Added `users.kyc_verified` and `users.kyc_verified_at` in `migrations/003_kyc_threshold.sql`.
- Transactions below the configured threshold do not require verification.
- Transactions above either `$600` or `12,000 ZMW` require a verified account; the lower reached threshold applies.
- The threshold is checked using the latest BTC/USD and BTC/ZMW prices.
- The policy covers external Lightning deposits, mobile-money deposits, Lightning withdrawals, on-chain withdrawals, and mobile-money withdrawals.
- Internal vault transfers are not treated as external transactions.
- Added admin-only approval endpoint: `PUT /api/kyc/:userId` with `{ "verified": true }`.
- Web and mobile auth responses expose the verification status.
- Configuration is available through `KYC_TRANSACTION_LIMIT_USD_CENTS` and `KYC_TRANSACTION_LIMIT_ZMW`.

Open requirement:

- The admin endpoint records an approval state but does not perform identity verification itself. A compliant document/KYC provider and review workflow still need to be selected before public launch.

### Step 9 - Repair Mobile Dependency Installation

Status: Completed on 2026-08-27.

- Installed the Expo React Native dependencies in `mobile/node_modules`.
- Regenerated `mobile/package-lock.json` against `https://registry.npmjs.org` because the previous lockfile referenced an unavailable private package host.
- Repaired the incomplete `@expo-google-fonts/inter` installation.
- Confirmed all declared top-level mobile dependencies are valid.
- Confirmed Expo configuration loads successfully.

Validation:

- `cd mobile; npx tsc --noEmit`: passed.
- `cd mobile; npm ls --depth=0`: passed.
- `cd mobile; npx expo config --type public`: passed.

### Step 10 - Remove Unused Project Tooling

Status: Completed on 2026-08-27.

- Removed unused deployment/editor metadata directories and files from the repository.
- Removed the unused Vite configuration wrapper and replaced it with standard TanStack Start, Router, React, Tailwind, and TypeScript path plugins.
- Removed the unused Bun configuration and lockfile.
- Preserved Docker, PostgreSQL, migrations, and application entrypoints because they are part of the app's runtime and deployment path.
- Updated documentation to describe the current npm, Docker, and Expo workflows.

Validation:

- `npm install --package-lock-only --ignore-scripts --registry=https://registry.npmjs.org`: passed.
- `npm run build`: passed.
- Repository scan found no legacy hosting/editor platform references outside Git history and generated dependencies.

### Step 11 - Product-Specific Privacy and Terms Draft

Status: Completed on 2026-08-27.

- Expanded web and mobile `/privacy` and `/terms` pages to reflect the current UStack product.
- Documented custodial Blink-backed balances and the internal UStack ledger honestly.
- Documented Stack, HODL, Lightning, Mobile Money, Price Protection, provider dependencies, fees,
  limits, reversibility risks, account closure, complaints, suspension and liability boundaries.
- Documented the current verification policy: transactions above either `$600` or `12,000 ZMW`
  require verification, while lower transactions may be available without verification.
- Added privacy coverage for account data, payment data, device/session data, security, retention,
  international processing, data rights, automated rules and deletion limitations.
- Kept all legal-entity, registration-number, address and privacy-contact placeholders explicit.

Publication requirements:

- Replace bracketed placeholders with the real operating entity's verified information.
- Have a Zambian lawyer review the pages against the final custody, payment, licensing and data-
  protection arrangements before accepting public real-money deposits.

Validation:

- `npm run build`: passed.
- `cd mobile; npx tsc --noEmit`: passed.
- `git diff --check`: passed.

### Step 12 - Synchronize Database Exports

Status: Completed on 2026-08-27.

- Compared the old full database dump against migrations 001, 002 and 003.
- Confirmed migration 001 was already present in the dump.
- Added `treasury_state.auto_swap_enabled` to the full and schema-only exports.
- Added `users.kyc_verified` and `users.kyc_verified_at` to the full and schema-only exports.
- Updated `scripts/setup-db.ts` so new databases create these fields and existing databases receive them idempotently.
- Existing exported data remains compatible because the new fields use safe defaults and the explicit data-copy column lists remain valid.

Validation:

- Both SQL exports contain all migration fields.
- `npm run build`: passed.
- `git diff --check`: passed.

### Step 13 - Price Protection Safety Review

Status: Completed on 2026-08-27.

- Confirmed the price loop fetches and stores BTC/USD and BTC/ZMW prices every 60 seconds.
- Confirmed the protection state machine uses a 5-minute confirmation period before a transition.
- Confirmed the treasury kill switch prevents automatic transitions when `auto_swap_enabled` is false.
- Prevented the service from recording a successful protection or recovery transition when Blink reports
  that there were no funds to move.
- Fixed threshold evaluation after a new high-water price is stored.
- Updated user-facing copy to describe treasury-level rule-based protection honestly; it is not insurance
  and does not guarantee protection of individual balances.

Current operation:

- Protection is disabled by default until an administrator enables it through the authenticated treasury
  control endpoint. This is intentional while live treasury operations, alerts and reconciliation are
  being prepared.
- When enabled, the system swaps the available shared treasury balance, not individual user wallets. The
  internal ledger balances remain denominated in sats and withdrawals convert from the protected treasury
  position when required.

Remaining launch requirements:

- Add automated tests for timer, kill-switch, no-op and provider-failure paths.
- Add monitoring and alerts for stale prices, failed swaps, reserve shortfalls and ledger/treasury mismatch.
- Add an operations runbook before enabling this with public funds.

### Step 14 - Apply Updated Schema to Docker Database

Status: Completed on 2026-08-27.

- Started the local PostgreSQL container with `npm run db:up`.
- Ran `npm run db:setup` against the container.
- Applied migrations 001, 002 and 003 successfully without deleting existing data.
- Verified `treasury_state.auto_swap_enabled` exists and defaults to `false`.
- Verified `users.kyc_verified` exists and defaults to `false`.
- Verified `users.kyc_verified_at` exists as a timestamp field.

### Step 15 - Start Local Docker App

Status: Completed on 2026-08-27.

- Started the Docker PostgreSQL and web app services using `docker-compose.dev.yml`.
- Fixed a corrupted migration block in `scripts/setup-db.ts` that prevented the container from starting.
- Preserved the existing Postgres volume and application data.
- Restarted the app after the fix and confirmed the container remains running.

Validation:

- `docker compose -f docker-compose.dev.yml ps`: app running, Postgres healthy.
- `http://localhost:5000/`: HTTP 200.
- `http://localhost:5000/privacy`: HTTP 200.
- `http://localhost:5000/terms`: HTTP 200.
- Docker database query confirmed database `ustack` with existing users and treasury state.

### Step 16 - Fix Admin Route HMR Crash

Status: Completed on 2026-08-27.

- Investigated the `Duplicate declaration "hot"` overlay reported for `admin.treasury.tsx`.
- Confirmed the current source contained no `hot` declaration; the error was a stale Vite/HMR transform
  from the earlier corrupted route state.
- Restarted the Docker app process to clear the stale transform state.
- Confirmed the admin treasury route now responds successfully.

Validation:

- `http://127.0.0.1:5000/admin/treasury`: HTTP 200.
- No fresh duplicate-declaration or route-transform error appeared after restart.

### Step 17 - Fix Client Server-Only Import Boundary

Status: Completed on 2026-08-27.

- Moved the security implementation behind a dynamic server-side import in `security.functions.ts`.
- Extended the Vite client shim for server-only database, auth, payment, wallet and policy modules
  imported by client-reachable server functions.
- Preserved real implementations for SSR and server execution; browser code continues calling through
  TanStack server functions.

Validation:

- `npm run build`: passed for client and SSR bundles.
- `http://127.0.0.1:5000`: HTTP 200.
- No client import-protection error for `db/index.server.ts` or `security.server.ts`.

### Step 18 - Configure Local Admin Access

Status: Completed on 2026-08-27.

- Generated a cryptographically random local `ADMIN_TOKEN` and added it to the ignored `.env` file.
- Restarted the Docker app so the token is loaded into the container.
- Verified the token is accepted by `/api/treasury-status`.
- Confirmed automatic treasury swaps remain disabled (`auto_swap_enabled=false`).

Remaining issue:

- In the current Vite development server, `/api/treasury-dashboard` is falling through to the page
  handler instead of returning dashboard JSON. The admin token itself works, but the dashboard data
  route needs to be wired through the direct server API handler before using the dashboard UI.

### Step 19 - Wire Treasury Dashboard API

Status: Completed on 2026-08-27.

- Added `GET /api/treasury-dashboard` to the direct development server treasury API handler.
- Added admin-token authentication for the dashboard data endpoint.
- Returned the dashboard fields expected by `admin.treasury.tsx`, including wallet balances,
  liabilities, pending Mobile Money transactions, transfer history and reserve status.
- Recreated the Docker app container so the local `ADMIN_TOKEN` was injected correctly.

Validation:

- `/api/treasury-status`: authenticated HTTP 200 JSON.
- `/api/treasury-dashboard`: authenticated HTTP 200 JSON.
- `npm run build`: passed.

### Step 20 - Build Admin Operations Center

Status: Completed on 2026-08-27.

- Expanded `/admin/treasury` into an operations center with Overview, Users, Transactions, Audit and
  Controls views.
- Added authenticated user visibility for account status, verification status, balances and last activity.
- Added transaction visibility for type, amount, method, status, timestamps and provider references.
- Added recent audit/activity visibility for investigation and support workflows.
- Added reserve, liabilities, pending Mobile Money and wallet-transfer visibility to the overview.
- Added audited user verification and account suspend/restore controls.
- Added the treasury auto-swap enable/disable control with the existing admin token guard.
- Did not add direct balance editing or silent fund movement; those require a future controlled ledger
  adjustment workflow with elevated permissions and dual approval.

Validation:

- Authenticated `/api/treasury-dashboard`: HTTP 200 JSON with Docker database data.
- `/api/treasury-status`: HTTP 200 JSON.
- `npm run build`: passed for client and SSR bundles.
- `git diff --check`: passed.

### Step 21 - Expand Admin Coverage

Status: Completed on 2026-08-27.

- Added Stack and HODL vault visibility with owner, type, goal, progress, lock date, penalty and status.
- Added provider/configuration visibility for Blink, reserve wallet, Lipila, Resend and database.
- Added system settings visibility for withdrawal limits, verification thresholds and Mobile Money
  reconciliation state.
- Kept user identity data and financial state as separate fields in the admin response.
- Preserved the principle that admins can inspect financial data but cannot directly edit balances or
  move customer funds from the panel.

Validation:

- Authenticated dashboard response contains users, transactions, audit logs, vaults, providers and
  settings from the Docker database.
- Current local snapshot: 3 users, 8 transactions and 37 audit entries.
- `npm run build`: passed.
- `git diff --check`: passed.

Still planned for a later controlled-operations phase:

- Role-based admin accounts and least-privilege permissions.
- Pending withdrawal review/approval workflow.
- Immutable dedicated admin audit table with actor identity and before/after values.
- Controlled ledger-adjustment workflow requiring reason and dual approval.
- Editable fee, limit, feature and maintenance settings with elevated permission.
- Real provider health checks, alerts, reports and reconciliation actions.

### Step 22 - Redesign the Admin Control Center

Status: Completed on 2026-08-27.

- Redesigned `/admin/access` around the supplied SaaS dashboard reference while keeping UStack
  branding, restrained financial status colors and responsive behavior.
- Added a persistent operations sidebar for Overview, Users and accounts, Transactions, Stack and HODL,
  Audit log, Infrastructure and Risk controls.
- Added dashboard metric cards for user liabilities, main wallet, reserve wallet and pending work.
- Added an operations queue, provider/treasury health panel, recent users and recent activity panels.
- Added searchable table views for users, transactions, vaults and audit records.
- Added mobile navigation, loading/error states, session-based admin sign-in, refresh controls and
  responsive horizontal table handling.
- Kept financial actions intentionally narrow: user verification, account suspend/restore and the
  existing guarded treasury auto-swap toggle are available; direct balance edits and fund movement are
  still excluded.

Validation:

- `npm run build`: passed; client and SSR bundles include the redesigned admin route.
- Focused TypeScript diagnostics for the admin route and treasury API: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.
- Docker runtime verification was blocked when Docker Compose stopped returning service/API output after
  restart; the last known authenticated dashboard snapshot remains HTTP 200 with users, transactions,
  audit logs, vaults, providers and settings.

### Step 23 - Password Admin Login and Protected Account Recovery

Status: Completed on 2026-08-27.

- Changed the admin login heading to `Ustack Admin Access` and replaced browser token entry with a
  password-backed login at `/api/admin-login`.
- Added short-lived signed admin sessions that expire after two hours. Existing admin API controls accept
  these sessions; the legacy `ADMIN_TOKEN` remains server-side compatibility only.
- Added `ADMIN_PASSWORD_HASH` for bcrypt-protected deployments and an `ADMIN_PASSWORD` fallback for local
  development. Configure one before using the admin page.
- Added `/account-recovery`, linked from normal login, for PIN-reset and email-change requests.
- Recovery requires the username and current account email to match, a one-time code sent to the current
  email, and a second one-time code sent to the new email for email changes.
- Verified requests are stored as pending manual-review records. No client request can directly reset a PIN
  or change an email; support/admin review and any additional identity or payment evidence remain required.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Focused diagnostics for admin login, recovery, server dispatch and account routes: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

Open risks:

- The recovery review/approval UI and actual controlled reset execution are intentionally not implemented yet.
- Password setup must be completed in the deployment secret store before admin login is usable.

### Step 24 - Persistent Admin Password Change

Status: Completed on 2026-08-27.

- Configured the local admin bootstrap password through the ignored `.env` file.
- Added the `admin_credentials` table, which stores only a bcrypt hash and update timestamp.
- Added `PUT /api/admin-password`, protected by the signed admin session, requiring matching passwords
  between 10 and 256 characters.
- Added a Change admin password form under the dashboard Risk controls view.
- Future admin logins prefer the database hash, so a dashboard password change persists across restarts.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Changed-file diagnostics: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

Deployment note:

- Run the normal Docker startup/setup once so `admin_credentials` is created before using the password
  change form. The existing local bootstrap password remains available until the first change.

### Step 25 - Lock Web Sessions for Daily PIN Re-entry

Status: Completed on 2026-08-27.

- Kept normal user access and refresh tokens in browser `localStorage`, so closing and reopening the web
  app does not require a new OTP while the session remains valid.
- Preserved the web app lock on tab backgrounding, browser switching and inactivity, with the existing PIN
  unlock screen used to return to the app.
- A browser reload starts the authenticated app in the locked state, requiring PIN or enabled biometric
  authentication before showing account data.
- Removed the web PIN setup action from Settings. Web users see that PIN setup is available in the UStack
  mobile app; users with an existing PIN can still change it and use it to unlock the web app.
- Kept explicit Log out behavior available for users who want to end the saved session completely.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Focused diagnostics for AppShell, AppLock, Settings and AuthContext: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 26 - Restore Web PIN Setup and Keep Biometrics Mobile-only

Status: Completed on 2026-08-27.

- Restored PIN setup and PIN change in the web Settings security section.
- Removed fingerprint/biometric setup controls from the web Settings flow.
- Web PIN setup now completes directly without opening biometric enrollment.
- Web re-entry uses the PIN lock only; native mobile PIN and biometric setup remain unchanged.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Focused diagnostics for AppShell, AppLock, Settings and SecuritySetupSheet: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 27 - Refocus Admin Panel Around Operations

Status: Completed on 2026-08-28.

- Restructured the admin sidebar around the recommended first-version domains: Overview, Users,
  Transactions, Balances, Verification, Stack, PriceShield and Settings.
- Added an operator-focused Overview with user count, active users, ledger liabilities, wallet balances,
  pending work, failed transactions and a Needs attention panel.
- Added dedicated balance/reconciliation snapshot, verification status, PriceShield state and combined

### Step 28 - Explicit Pilot Launch Guardrails

Status: Completed on 2026-08-31.

- Centralized the launch-mode gating in `src/lib/config.server.ts` so public-only features are only enabled when the environment explicitly says so.
- Kept the current development and pilot behavior unchanged to preserve the live app experience while making the public-launch controls reviewable.
- Added explicit public-signup, public-deposit, and public-withdrawal checks in the real server flows rather than only in configuration helpers.
- Ensured the current pilot/dev defaults stay permissive until a public launch is intentionally approved.

Validation:

- `npm run build`: passed.
- Changed server paths remain compatible with the existing app behavior in local development.

Remaining work:

- Document the exact environment variables required for a public launch before switching `USTACK_LAUNCH_MODE=public`.
- Add stricter operator review and alerts before using public withdrawal access in production.

### Step 29 - Harden Server Validation and API Limits

Status: Completed on 2026-08-31.

- Tightened the mobile-money server API validation for provider selection and phone-number formatting before calling Lipila.
- Added explicit launch gating to deposit and withdrawal flows so public-only features are reviewed before activation.
- Preserved the existing product behavior for development and pilot modes while making the launch safety checks visible and enforceable.
- Kept the server validation focused on the real financial inputs that were previously accepting loosely formatted or ambiguous values.

Validation:

- `npm run build`: passed.
- TypeScript diagnostics for the edited server files remained clean.

Open items remaining before a public product:

- Real provider reconciliation and alerting for failed or duplicate settlement events.
- Production runbook, admin freeze procedures, and KYC review workflow.
- Independent security review and operational controls for real-money funds.
  settings/control views using the existing authenticated dashboard API.
- Kept the panel honest about current capabilities: verification cases, provider reconciliation, withdrawal
  approvals, reports, notifications and role management are not represented as completed workflows until
  their backend data and permissions exist.
- Preserved existing user, transaction, Stack/HODL, account control, audit and password-management behavior.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Admin route diagnostics: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 28 - Apply UStack Admin Brand Palette

Status: Completed on 2026-08-28.

- Updated the admin panel visual system to use Deep Navy `#102040` as the primary shell and text color.
- Updated action buttons and active navigation states to Bright Orange `#F36C00`.
- Updated content surfaces to White `#FFFFFF` and workspace/borders to Light Gray `#F0F0F0`.
- Preserved semantic warning and success colors for operational risk signals while keeping the UStack
  brand colors dominant.
- Applied the palette to the authenticated dashboard and admin login surface.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Admin route and stylesheet diagnostics: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 29 - Apply UStack Palette Across Web and Mobile

Status: Completed on 2026-08-28.

- Updated shared web theme tokens to use Deep Navy `#102040` for primary text/navigation and Bright
  Orange `#F36C00` for actions and active states.
- Updated web backgrounds and cards to White `#FFFFFF` with Light Gray `#F0F0F0` surfaces and borders.
- Updated the shared UStack logo and web alert accent to the new orange brand color.
- Updated mobile `Colors` tokens, app background, Android/splash chrome, notification accent and system
  interface style to match the same navy/orange/white/light-gray system.
- Retained green and red only where color communicates success, failure or financial risk.

Validation:

- `npm run build`: passed for web client and SSR bundles.
- `cd mobile; npx tsc --noEmit --pretty false`: passed.
- `cd mobile; npx expo config --type public`: passed.
- Changed-file diagnostics: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 30 - Fix Admin Dashboard Post-login Crash

Status: Completed on 2026-08-28.

- Restored the missing `Server` icon import used by the admin System health panel.
- The missing runtime import caused the dashboard to fail after successful admin authentication and show
  the generic page error screen.
- Confirmed the local admin password endpoint returns HTTP 200 and the authenticated dashboard endpoint
  returns HTTP 200 with live users and transaction data.

Validation:

- `npm run build`: passed for client and SSR bundles.
- Admin route diagnostics: no errors.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 31 - Verify Admin Dashboard in Docker Browser Runtime

Status: Completed on 2026-08-28.

- Reproduced the post-login error in the browser and captured the actual exception: `ReferenceError:
  Server is not defined` in the admin health panel.
- Removed the stale icon reference from the health panel and restarted the Docker app container to clear
  the Vite transform cache.
- Confirmed the supplied admin password logs in successfully and the dashboard API returns HTTP 200.
- Confirmed the browser renders the complete Overview with navigation, metrics, attention signals, system
  health, recent users and recent activity.

Validation:

- Docker app container: running on `127.0.0.1:5000`.
- Admin login: HTTP 200.
- Dashboard API: HTTP 200.
- Browser admin Overview: rendered successfully without the generic error page.

### Step 32 - Launch Readiness Audit and Product Gap Review

Status: Completed on 2026-08-31.

- Reviewed the actual project architecture against the product claims and operational requirements.
- Verified the current codebase includes real auth, wallet, vault, treasury, webhook, provider and admin
  logic rather than a pure mock UI.
- Confirmed the application builds successfully as a working baseline and can be used for controlled
  operational review.
- Audited the project for what is implemented, partially implemented, mocked, risky or missing before
  public financial deployment.
- Produced the final launch-readiness assessment in `USTACK_LAUNCH_READINESS.md`.
- Concluded that the app is a promising internal fintech prototype with real backend logic, but not yet
  finance-safe for unrestricted public operation.

Validation:

- `npm run build`: passed with warning-only route notices from API files handled directly by `src/server.ts`.
- Project review findings were cross-checked against the live server, database schema, auth flow, payment
  integrations and treasury logic.
- `git diff --check`: passed; only existing line-ending normalization warnings were reported.

### Step 33 - Define Controlled Student Launch and Public Launch Gates

Status: Completed on 2026-08-31.

- Documented the exact conditions required for a controlled student launch: narrow cohort, low-risk caps,
  manual review, freeze controls, operational monitoring, and a supervised pilot-only runbook.
- Documented what still remains before any public product handling real funds: accounting integrity,
  reconciliation, provider operational controls, compliance review, security hardening, and a live
  incident-response process.
- Recorded the final recommendation that UStack is suitable for a supervised student pilot only, not a
  public real-money launch yet.
- Kept the practical recommendation honest: the project needs a short hardening sprint before public
  release, and a pilot-first model before any broader rollout.

Validation:

- Final recommendation captured in `USTACK_LAUNCH_READINESS.md`.
- Build verification remains valid: `npm run build` passed.
- Project log and launch summary now align with the codebase evidence and operational risk assessment.

### Step 34 - Add Non-Breaking Launch-Mode Guardrails

Status: In progress on 2026-08-31.

- Added a launch-mode config layer to `src/lib/config.server.ts` so the project can explicitly mark a
  `development`, `pilot`, `public`, or `maintenance` state without changing existing flows unless a launch
  mode is deliberately configured.
- Kept the defaults safe and non-invasive: the app still behaves as it currently does unless deployment
  settings explicitly turn on public access or public-withdrawal behavior.
- Added a feature guard helper that throws when a public-only feature is requested while the server is in
  a pilot or maintenance configuration.
- This creates a first, non-breaking protective layer for the controlled pilot path and makes future
  public-launch gates explicit instead of implicit.

Validation:

- `npm run build`: passed after the config-only change.
- No existing runtime flow was modified beyond the new launch-mode configuration helpers.
- This is intentionally a guardrail foundation, not a redesign or feature change.

### Step 35 - Harden Concurrent Withdrawal Limits

Status: Completed on 2026-09-03.

- Added a focused Node test runner using the existing `tsx` dependency.
- Added six automated tests covering invalid amounts, exact per-transaction boundaries, invalid configuration values, and daily-limit boundaries.
- Rechecked the daily withdrawal total inside the same database transaction that locks the user's wallet row and creates the withdrawal sentinel.
- Applied the transaction-local check to Lightning, on-chain and Mobile Money withdrawals.
- Kept the standalone policy check for fee estimates and preserved the existing KYC and launch-mode checks.

Validation:

- `npm test`: passed, 6 tests.
- `npm run build`: passed.
- Changed-file diagnostics: no errors.

Open risk:

- The new tests use injected query results and do not yet execute competing requests against a dedicated PostgreSQL test database.

### Step 36 - Add PostgreSQL Withdrawal Concurrency Test

Status: Completed on 2026-09-03.

- Added `npm run test:integration` for a real PostgreSQL concurrency test.
- The test creates an isolated temporary user and wallet, runs two competing 1,500-sat reservations against a 2,000-sat daily limit, and verifies that exactly one succeeds.
- The test cleans up its temporary user and closes the database pool after execution.
- Kept integration coverage separate from `npm test`, so unit validation does not require a running database.

Validation:

- `npm test`: passed, 6 tests.
- `npm run test:integration`: passed with Docker PostgreSQL healthy, 1 test.
- Changed-file diagnostics: no errors.

### Step 37 - Add Safety Integration Coverage

Status: Completed on 2026-09-03.

- Extended the Docker-backed PostgreSQL test suite to cover the treasury auto-swap kill switch.
- Verified a disabled kill switch clears a pending protection action without changing treasury mode.
- Verified funded account deletion is blocked and zero-balance deletion cascades to the user's wallet.
- Kept treasury state restoration and temporary-user cleanup in the test teardown.

Validation:

- `npm test`: passed, 6 tests.
- `npm run test:integration`: passed, 3 tests.
- Changed-file diagnostics: no errors.

### Step 38 - Add Provider Settlement Integration Coverage

Status: Completed on 2026-09-03.

- Added PostgreSQL-backed Mobile Money webhook tests using isolated temporary users and transaction references.
- Verified duplicate successful webhooks credit a wallet exactly once and create only one reserve transfer.
- Verified failed deposit webhooks mark the transaction failed without crediting sats.
- Preserved the existing atomic pending-to-processing claim and mock reserve idempotency behavior.

Validation:

- `npm test`: passed, 6 tests.
- `npm run test:integration`: passed, 5 tests.
- Changed-file diagnostics: no errors.

Open risk:

- Withdrawal recovery after provider failure and live provider reconciliation/alerting still require coverage and operational validation.

### Step 39 - Make Withdrawal Recovery Atomic

Status: Completed on 2026-09-03.

- Changed stuck-withdrawal recovery to claim each initiated transaction and perform the wallet refund, failed status update, and refund activity log in one database transaction.
- Prevented a process failure between wallet credit and status update from causing a duplicate refund on a later recovery pass.
- Added an isolated PostgreSQL regression test for a stale initiated withdrawal.

Validation:

- `npm test`: passed, 6 tests.
- `npm run test:integration`: passed, 6 tests.
- `npm run build`: passed.
- Changed-file diagnostics: no errors.

### Step 40 - Add Pilot Operations Freeze and Runbook

Status: Completed on 2026-09-03.

- Added `migrations/004_operations_freeze.sql` and the idempotent setup change for `treasury_state.operations_frozen`.
- Added `assertOperationsOpen()` and wired the freeze into web Lightning, on-chain, Mobile Money, and mobile deposit entry points.
- Extended the authenticated treasury control API and status/dashboard data with the freeze state.
- Added [USTACK_PILOT_OPERATIONS_RUNBOOK.md](USTACK_PILOT_OPERATIONS_RUNBOOK.md) and [USTACK_MONITORING_CHECKLIST.md](USTACK_MONITORING_CHECKLIST.md).
- Added PostgreSQL regression coverage proving frozen operations reject and treasury/admin state remains recoverable.

Validation:

- `npm run db:setup`: passed against Docker PostgreSQL.
- `npm test`: passed, 6 tests.
- `npm run test:integration`: passed, 7 tests.
- `npm run build`: passed.
- Changed-file diagnostics: no errors.

Remaining external gates:

- Monitoring delivery, alert ownership, provider certification, independent security review, legal/KYC approval, backup restore drill, and pilot sign-off remain required.

## Open Items

These items remain to be addressed in future steps:

- Resolve the generated TanStack route tree mismatch for `/privacy` and `/terms`.
- Fix the existing mobile TypeScript configuration and missing Expo dependency validation.
- Add integration coverage for withdrawal recovery after provider failure, plus provider reconciliation alerts and runbooks.
- Review whether limits should vary by user verification level, payment rail, or regulatory policy.
- Define the operational and compliance process for identity checks, transaction monitoring, freezes, and account closure.
- Review custody, reserve, reconciliation, and incident-response procedures before public launch.

### Step 41 - Add Operations Health Snapshot

Status: Completed on 2026-09-03.

- Added authenticated `GET /api/operations-health` for machine-readable operator checks.
- Added checks for operations freeze state, price freshness, pending deposit and withdrawal age,
  reserve minimum, and unresolved withdrawal recovery.
- Included current balances, backlog counts, failed transactions from the last 24 hours, thresholds,
  and fetch timestamp for monitoring integrations and daily evidence.
- Added configurable `OPERATIONS_PENDING_AGE_MINUTES` and `OPERATIONS_PRICE_MAX_AGE_MINUTES` settings.
- Loaded the health snapshot alongside the admin dashboard request and retained the existing refresh cycle.

Validation:

- `npm test`: passed, 6 tests.
- `npm run test:integration`: passed, 8 tests.
- `npm run build`: passed.
- `git diff --check`: passed.

Remaining external gate:

- Connect the endpoint to an owned alerting destination and escalation policy before unattended operation.

## Next Step Template

### Step N - Title

Status: Planned / In progress / Completed.

Date:

Goal:

Web changes:

Mobile changes:

API and database changes:

Environment or deployment changes:

Validation:

Open risks:
