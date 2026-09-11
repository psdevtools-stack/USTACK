# UStack

Bitcoin savings vault app — web (TanStack Start + Vite SSR) + native mobile (Expo React Native).

## Stack

- **Frontend/SSR**: TanStack Start (React + Vite), TailwindCSS, shadcn/ui
- **Mobile**: Expo React Native with Expo Router
- **Database**: PostgreSQL (via `pg` pool, `DATABASE_URL`)
- **Auth**: JWT sessions + OTP email verification
- **Email**: Resend (`RESEND_API_KEY`)
- **Bitcoin**: Blink API (`BLINK_WALLET_ID`)

## Running the app

```bash
npm install && npm run dev
```

Serves on port 5000. The `Start application` workflow handles this automatically.

## Environment variables / secrets

| Key               | Type    | Notes                                              |
| ----------------- | ------- | -------------------------------------------------- |
| `DATABASE_URL`    | env var | PostgreSQL connection string                       |
| `BLINK_WALLET_ID` | env var | Blink wallet ID (non-sensitive)                    |
| `RESEND_API_KEY`  | secret  | Email delivery via Resend                          |
| `JWT_SECRET`      | secret  | Signs auth tokens — keep secret, rotate if exposed |
| `SESSION_SECRET`  | secret  | Server session signing                             |

> Keep `RESEND_API_KEY` and `JWT_SECRET` in your deployment platform's secret manager.

## Database

PostgreSQL schema is in `exports/ustack-schema-export.sql`.
One migration applied: `migrations/001_dual_wallet_treasury.sql` (dual-wallet treasury support).

Tables: `users`, `vaults`, `wallets`, `transactions`, `wallet_transfers`, `sessions`,
`profiles`, `btc_prices`, `notifications`, `otp_codes`, `price_protection`,
`treasury_state`, `treasury_transitions`, `activity_logs`.

## Product architecture

```text
					   USTACK
						|
				   Student account
						|
			  +------------+------------+
			  |                         |
		    DEPOSIT                  AVAILABLE
			  |                       BALANCE
		+------+-------+                  |
		|              |                  |
	Mobile Money    Lightning             |
		|              |                  |
		+------+-------+                  |
				 +----------> UStack <------+
						|
			 +-------------+-------------+
			 |             |             |
			 v             v             v
		    STACK          HODL       PRICE PROTECTION
		 Goal saving    Time lock     Treasury risk rule
			 |             |             |
			 +-------------+-------------+
						|
						v
					    USE
						|
			  +------------+------------+
			  |            |            |
			  v            v            v
			 Send         Pay       Withdraw
								   |
						+------------+------------+
						|            |            |
						v            v            v
					Mobile Money  Lightning    On-chain*

* On-chain withdrawal availability depends on the deployed payment configuration.
```

UStack currently maintains custodial balances in an internal ledger. Bitcoin backing the service
is held in wallets operated through the configured Bitcoin infrastructure provider; users do not
control those private keys. Price Protection operates at the shared treasury level and is not
insurance or a guarantee that every individual balance will retain its value.

## Mobile build

Run mobile development commands from the `mobile` directory with Expo:

```bash
npm install
npm start
```

## User preferences

- Keep the existing project structure and stack.
