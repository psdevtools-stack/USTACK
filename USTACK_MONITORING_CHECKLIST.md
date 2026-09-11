# UStack Pilot Monitoring Checklist

## Required signals

The authenticated `GET /api/operations-health` endpoint exposes these checks as machine-readable
JSON for an external monitor or scheduled operator review. It reports `ok` or `attention_required`,
the active thresholds, current balances, price age, backlog counts, failed transactions and unresolved
withdrawal recoveries. It does not send alerts by itself.

| Signal | Condition | Action | Owner |
| --- | --- | --- | --- |
| Stale BTC price | Latest price exceeds the approved age | Freeze movement and investigate price provider | Engineering |
| Pending deposit backlog | Pending deposits exceed the pilot service window | Check Lipila status and webhook delivery | Operations |
| Pending withdrawal backlog | Pending withdrawals exceed the pilot service window | Check Lipila status, reserve transfer, and recovery | Operations |
| Failed settlement | Provider callback or reserve transfer fails | Preserve pending state and investigate retry | Engineering |
| Treasury drift | Wallet transfers and transaction records disagree | Freeze movement and reconcile manually | Risk owner |
| Low reserve | Reserve is below `RESERVE_MINIMUM_BALANCE` | Freeze Mobile Money payouts and replenish reserve | Treasury operator |
| Failed recovery | Initiated withdrawal remains unresolved after restart | Freeze movement and inspect recovery logs | Engineering |
| Repeated user failures | Multiple failed attempts from one account or provider | Suspend account or provider path for review | Operations |

## Daily evidence

Record these values with timestamp and operator:

- Main provider BTC balance
- Reserve provider BTC balance
- Total user liabilities
- Pending deposit count and oldest age
- Pending withdrawal count and oldest age
- Failed transaction count
- Recovery refund count
- Latest BTC/USD and BTC/ZMW price age
- Current `operations_frozen` state
- Current `auto_swap_enabled` state

## Alert delivery

The repository exposes the data needed for these checks through the admin dashboard, treasury status,
and authenticated operations-health endpoints. Production alert delivery still requires an owned
monitoring system, notification destinations, escalation policy, and an on-call owner. Health thresholds
can be configured with `OPERATIONS_PENDING_AGE_MINUTES` and `OPERATIONS_PRICE_MAX_AGE_MINUTES`.

Until those are deployed, the pilot requires a human daily review and must not be treated as unattended financial infrastructure.
