# FlowStock

A full-stack inventory and order-management application built with Next.js 16, React 19, TypeScript, Express, Prisma 6 and MySQL-compatible SQL. Socket.IO distributes committed inventory updates to authenticated clients.

## Implemented workflows

- Catalog, categories, warehouses, suppliers and customers: search, pagination, creation, editing, details and guarded soft archival.
- Purchase orders: multi-item drafts, editing, submission, approval, partial receipts, cancellation and receipt history.
- Sales orders: multi-item drafts, confirmation, reservation, partial dispatch, validated cumulative returns and cancellation with reservation release. Dispatched orders cannot be cancelled.
- Inventory: warehouse balances, on-hand/reserved/available quantities, movement ledger, stock in/out, physical reconciliation including zero counts, and atomic warehouse transfers.
- Replenishment: create a purchase draft from a low-stock report or a stock-balance row; review its supplier, warehouse, quantities and pricing before submission.
- Notifications: persisted unread counts, individual/read-all actions and links to relevant orders.
- Reports: warehouse/date filters, valuation, low stock, movements, purchase orders and sales orders; permission-controlled CSV exports include all matching rows. Operational order values are not collected payment revenue.
- Documents: printable orders, goods receipts, dispatch notes and sales returns.
- Accounts: cookie sessions, refresh rotation, Viewer-only public registration when enabled, role-aware navigation, profile editing and password changes. Email recovery is available when its delivery service is configured.
- Payments: separate Stripe Connect payment requests, hosted Checkout, signed webhooks, participant-only history and durable receipt jobs. See [backend configuration](backend-node/README.md#stripe-connect-payments).

## Local setup

Use Node.js 22 LTS (22.14 or newer) or Node.js 24 LTS. Install dependencies from the repository root:

```powershell
npm run install:all
```

For a fresh checkout, copy `backend-node/.env.example` to `backend-node/.env`, and `frontend-next/.env.example` to `frontend-next/.env.development.local`. Keep actual credentials out of Git.

Use your own MySQL-compatible database, or start the provided local database:

```powershell
docker compose up -d
```

The Compose database is reachable at port **3307**. Set the backend URL to:

```dotenv
DATABASE_URL="mysql://flowstock:local-flowstock-password@127.0.0.1:3307/flowstock"
```

For a new empty database:

```powershell
cd backend-node
npm run db:generate
npm run db:deploy
npm run db:seed
cd ..
npm run dev
```

The frontend runs at `http://localhost:3000`, the API at `http://localhost:5001/api/v1`, and API docs at `/api/v1/docs`. Both development processes reload when source changes. Existing environment files are used as configured; the startup command does not replace them or run migrations automatically.

### Vercel frontend and Render backend

Local development uses `backend-node/.env` and `frontend-next/.env.development.local`; no root `.env` is required. Move existing localhost frontend overrides from `.env.local` into `.env.development.local`, because Next.js also loads `.env.local` in production builds. The checked-in `frontend-next/.env.production` contains only the public Render API and socket URLs. Hosted dashboard variables take priority over those defaults. The frontend API client, session refresh and Socket.IO share the backend URL configuration; production never silently falls back to localhost when the API URL is missing.

In **Vercel > Project Settings > Environment Variables**, select **Production** and set:

```dotenv
NEXT_PUBLIC_API_URL=https://nxt-node-inventory-managment.onrender.com/api/v1
NEXT_PUBLIC_WS_URL=https://nxt-node-inventory-managment.onrender.com
```

Redeploy the frontend after saving. `NEXT_PUBLIC_*` values are compiled into JavaScript at build time. Changing Render settings cannot update an already deployed frontend bundle. Set the variables for Preview too if using preview deployments. Vercel production builds now reject missing, localhost, or malformed backend URLs instead of publishing the local fallback.

In **Render > Backend Service > Environment**, set:

```dotenv
NODE_ENV=production
CORS_ORIGIN=https://nxt-node-inventory-managment.vercel.app,http://localhost:3000
APP_BASE_URL=https://nxt-node-inventory-managment.vercel.app
```

Save and deploy the backend with the updated environment. Keep the existing database and authentication secrets, and leave `COOKIE_DOMAIN` unset for these separate hostnames. CORS, CSRF and Socket.IO all require an exact allowed frontend origin. A deployment-specific Vercel hostname needs its own allowlist entry if used; prefer the stable production domain above.

To diagnose a browser failure, inspect **Network > Request URL**: it must point to the Render hostname, never `localhost:5001`. An allowed preflight returns `Access-Control-Allow-Origin` matching the frontend and `Access-Control-Allow-Credentials: true`. An unauthenticated `/auth/me` response may return 401 with those headers; that is an authentication response rather than a CORS failure.

### Existing databases

Do **not** run the initial migration against populated tables. Back up the database, compare it against `prisma/migrations/202611300001_baseline/migration.sql`, and review its schema diff. Only if that baseline already matches, mark it applied:

```powershell
cd backend-node
npx prisma migrate resolve --applied 202611300001_baseline
npm run db:deploy
```

The subsequent migration adds `inventory_commands`. It stores durable request results and payload fingerprints for inventory/order writes. Reusing a request key with changed data returns HTTP 409.

### Seeded demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | admin@inventory.com | Admin@123456 |
| Inventory Manager | manager@inventory.com | Manager@123456 |
| Staff | staff@inventory.com | Staff@123456 |

Seed only a development/demo database. Public registration is enabled by default and creates read-only Viewers. Set `ALLOW_PUBLIC_REGISTER=false` to close it. On Render, set `ALLOW_PUBLIC_REGISTER=true` and redeploy if an existing environment value has disabled registration. Create Account validates the name, email, password and confirmation, establishes a cookie session, and opens the dashboard. Roles and permissions are shared across this single-organization application.

## Accounts and administration

The header avatar opens the account menu. **My profile** (`/settings`) shows the user's identity, account status, membership date and role explanation. Users can edit their display name and avatar image URL, remove the image to use initials, and change their password with visibility controls and confirmation. A successful password change ends the current session and asks the user to sign in again.

New registrations receive **Viewer**, which provides read-only inventory and reporting access. Signing in preserves the account's stored role. Administrators can open **Users & roles** (`/users`) from the sidebar or account menu to search accounts and change another user's assigned role. The seeded Super Admin demo account can access this screen. Administrators cannot change their own role; only Super Admins can assign or change Super Admin access. Role updates are audited, and affected sockets reconnect to refresh permissions. User administration APIs require `users:read` / `users:write`; self-profile updates cannot assign roles.

## Form rules

List actions use labeled, keyboard-focusable buttons with icons and distinct archival styling. Forms identify required and optional fields, explain accepted formats and link inline errors to their controls. Invalid submissions are blocked in the browser and validated again by the API.

- Phone values are text, preserving leading zeros and country prefixes. Supported formatting is 7?15 digits with an optional leading `+`, spaces, hyphens and balanced parentheses. This checks format, not whether a number is assigned or reachable.
- Names are trimmed and require at least two characters. Email syntax, identifier formats and field-specific database length limits are enforced.
- Prices and discounts accept non-negative amounts with at most two decimal places. Stock quantities support up to four decimal places; movement quantities must be positive, while physical reconciliation may be zero. Tax percentages are limited to 0?100.
- Product maximum stock cannot be below minimum stock. Order discounts cannot exceed their line value, and monetary totals are bounded by the database limits.
- Optional contact fields can be cleared when editing. Clearing them stores `null`; leaving a field out of an API PATCH leaves it unchanged.

## Architecture and correctness

```mermaid
flowchart LR
  UI[Next.js workspaces] --> API[Express: cookies, CSRF, permissions, validation]
  API --> Service[Domain services]
  Service --> TX[SQL transaction and row locks]
  TX --> DB[(MySQL / TiDB)]
  TX --> Ledger[Movement ledger and audit history]
  TX --> Keys[Durable request results]
  TX --> Commit[Successful commit]
  Commit --> WS[Authenticated Socket.IO updates]
  WS --> UI
```

Stock rows and existing orders are locked before reading balances or changing lifecycle state. Transactions use READ COMMITTED, supported by MySQL and TiDB pessimistic transactions, with bounded deadlock/conflict retries. Stock, order quantities, movement records, command results and audit records commit together. Socket events publish after commit; failed/retried transactions do not publish their uncommitted events.

Every inventory/order mutation requires an `Idempotency-Key` header. The frontend supplies a UUID and preserves it across authentication retries. Cookie-authenticated mutations also require `X-CSRF-Token`, obtained from `GET /auth/csrf`.

Paginated API responses use `data: { items, pagination }`. Monetary order calculations use Prisma Decimal. Stock valuation uses the current catalog cost; FIFO and weighted-average costing are not implemented.

## Verification

```powershell
npm run check
npm test
npm run build
```

For an isolated browser run, the database account needs permission to create a temporary database. These helpers never reset the configured application database:

```powershell
cd backend-node
npm run verify:db
npm run verify:seed
npm run verify:serve
```

In a second terminal:

```powershell
cd frontend-next
$env:NEXT_PUBLIC_API_URL='http://localhost:5100/api/v1'
$env:NEXT_PUBLIC_WS_URL='http://localhost:5100'
npx next dev -p 3100
```

In a third terminal:

```powershell
cd frontend-next
npx playwright install chromium
$env:E2E_ALLOW_WRITES='true'
npm run test:e2e
```

Browser tests cover partial purchasing, sales reservations/dispatch/returns, duplicate requests, concurrent stock withdrawals, rollback, role restrictions, CSRF, reports, notifications, live sockets and mobile navigation. After stopping the verification servers, remove only the database recorded by the setup helper:

```powershell
cd backend-node
npm run verify:db -- remove
```

The optional payment database invariant test remains opt-in; normal tests do not mutate a configured database. `.verification/`, browser reports and local credentials are ignored by Git.

## Interview walkthrough

1. Explain the warehouse stock row, reserved quantity and movement ledger.
2. Create a purchase order; submit and approve it as the permitted role.
3. Receive part of the order, then finish receiving it. Open a printable goods receipt.
4. Create a sales order, reserve stock and dispatch it in two steps.
5. Return a subset; show that the API rejects excessive cumulative returns.
6. Show a second session updating after a committed stock movement.
7. Open low-stock reporting and create a replenishment draft.
8. Explain concurrent-withdrawal tests, idempotency, transaction rollback and permission enforcement.

## Release work and deliberate limits

- Live hosting, HTTPS/cookie behavior and production socket/webhook delivery still require deployment verification.
- Stripe sandbox onboarding and actual hosted payment collection require account credentials and a complete two-user sandbox walkthrough. Sales-order settlement, refunds and disputes are separate future work.
- Password-recovery delivery requires `RESEND_API_KEY`, a verified `EMAIL_FROM` sender and the correct `APP_BASE_URL`; no real email was sent during automated tests.
- Learnings currently has a schema and publication service. Video upload, processing callbacks, browsing/playback and the earlier 100-viewer target are not implemented or load-tested.
- Multi-tenant organization isolation, barcode scanning, batch/serial/expiry tracking and historical inventory costing are future extensions.
- The database-backed receipt worker must run continuously. Horizontal Socket.IO deployment needs a shared adapter; the current app uses one API instance.
- Reports currently materialize matching rows in memory. Larger datasets need bounded/streamed exports and measured query optimization.
- Local browser evidence and passing builds do not establish production load capacity. Docker/Compose definitions require verification on a machine with a running Docker engine.
