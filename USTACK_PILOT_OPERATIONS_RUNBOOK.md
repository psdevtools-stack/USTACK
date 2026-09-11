# UStack Pilot Operations Runbook

This runbook applies to a supervised student pilot only. It does not authorize a public real-money launch.

## Start-of-day checks

1. Confirm the app and PostgreSQL containers are healthy.
2. Run `npm run db:setup` and confirm no schema errors.
3. Check `/api/treasury-status` with an authenticated admin session.
4. Confirm `operations_frozen` is `false` only when the pilot is open.
5. Review pending deposits, pending withdrawals, failed transactions, and recent wallet transfers in `/admin/access`.
6. Compare total user liabilities with the main and reserve provider balances.
7. Record the check, operator, timestamp, and exceptions in the support log.

## Emergency freeze

Use the authenticated admin API when deposits or withdrawals must stop immediately:

```http
PUT /api/treasury-control
Authorization: Bearer <admin-session>
Content-Type: application/json

{"operationsFrozen": true}
```

A freeze blocks new Lightning and Mobile Money deposits and Lightning, on-chain, and Mobile Money withdrawal entry points. Admin access, status, investigation, and recovery remain available.

After freezing:

1. Do not resume movement until the exception is understood.
2. Preserve transaction IDs, provider references, timestamps, and error responses.
3. Check for ledger/provider mismatches and duplicate callbacks.
4. Escalate any unexplained balance difference to the risk owner.
5. Resume with `{"operationsFrozen": false}` only after an operator signs off.

## Reconciliation review

Review at least daily during the pilot and after every provider incident:

- Pending Mobile Money deposits older than the agreed service window
- Pending Mobile Money withdrawals older than the agreed service window
- Failed transactions and recovery refunds
- Duplicate webhook responses
- Wallet transfers without the expected transaction reference
- Total user liabilities versus provider wallet balances
- Reserve balance against `RESERVE_MINIMUM_BALANCE`
- Latest BTC/USD and BTC/ZMW price age

Any mismatch freezes operations until resolved or explicitly accepted by the risk owner.

## Withdrawal failure

1. Freeze operations if the provider confirms failure but the reserve reversal is missing.
2. Locate the transaction and provider reference in the admin dashboard.
3. Confirm the transaction status and wallet balance.
4. Confirm whether the recovery worker refunded the user exactly once.
5. Do not manually edit balances. Record the exception and use a reviewed recovery procedure.

## Provider outage or webhook failure

1. Freeze new movement if settlement state cannot be trusted.
2. Keep the original transaction pending where retry is safe.
3. Check provider status and webhook delivery logs.
4. Retry only through the idempotent provider/reconciliation path.
5. Verify the wallet, transaction, activity, and transfer records after retry.

## Server restart recovery

After a restart:

1. Confirm PostgreSQL is healthy.
2. Check for stale initiated withdrawals and recovery refunds.
3. Check processing/pending Mobile Money records.
4. Run the integration suite before reopening a development or pilot environment:
   `npm run test:integration`
5. Keep the freeze enabled until the review is complete.

## Backup and restore drill

Before pilot launch and at an agreed recurring interval:

1. Schedule `scripts/backup-postgres.ps1` daily on the production host with `USTACK_BACKUP_DIR` pointing to encrypted, access-controlled storage and `USTACK_BACKUP_RETENTION_DAYS` set by the operator.
2. Create a PostgreSQL custom-format backup: `./scripts/backup-postgres.ps1`.
3. Restore into an isolated database: `./scripts/restore-postgres.ps1 <dump-path> <isolated-database-url>`.
4. Run `npm run db:setup` against the restored database.
5. Compare row counts and liability totals with the source.
6. Record restore duration, failures, and owner sign-off.

## Pilot stop conditions

Freeze operations and escalate when any of these occur:

- Provider balance and UStack liabilities cannot be reconciled.
- A duplicate callback changes a balance more than once.
- A failed withdrawal cannot be refunded exactly once.
- Reserve liquidity falls below the approved minimum.
- Price data is stale beyond the approved threshold.
- Admin credentials or provider secrets may be exposed.
- An unreviewed account or transaction enters the pilot.

## Public-launch blockers

The pilot must not become public until independent security review, legal/compliance review, provider certification, formal accounting review, monitoring ownership, and disaster-recovery sign-off are complete.
