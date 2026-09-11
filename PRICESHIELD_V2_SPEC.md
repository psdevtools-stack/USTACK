# UStack PriceShield V2
## Research and Design Specification

**Status:** Research and design only. No production implementation is proposed in this document.

**Audit date:** 2026-09-03

## 1. Executive Summary

UStack's current PriceShield is a treasury-level BTC/USD switching mechanism. A server-side price loop fetches BTC/USD and BTC/ZMW from CoinGecko every 60 seconds, stores the observation, and evaluates one persisted treasury state. In BTC mode, a 2% decline from the stored high-water reference starts a five-minute confirmation timer. If the price remains at or below the threshold, UStack attempts to move the main Blink BTC balance into the Blink USD wallet. In USD mode, a price recovery above the same protection line starts another five-minute timer and may move the USD balance back into BTC.

**CURRENT IMPLEMENTATION:** The mechanism is real server-side code with persisted state, external Blink swaps, activity logs, transition records, and admin controls. It is disabled by default through `treasury_state.auto_swap_enabled`.

**PROBLEM:** The decision price is a single CoinGecko observation, the threshold is fixed, entry and recovery use the same line, there is no volatility filter or cooldown, and external execution and local state updates are not one atomic operation. The current five-minute timer reduces some noise but does not solve feed spikes, stale data, provider delay, slippage, repeated reversals, or crash reconciliation.

**RECOMMENDATION:** Preserve PriceShield as UStack's differentiating Bitcoin savings feature, but evolve it into a conservative state machine: validated multi-observation price input, short smoothing, a high-water reference with controlled upward movement, bounded hybrid thresholds, persistence-based confirmation, separate recovery hysteresis, an execution cooldown, explicit execution uncertainty, durable idempotency, and reconciliation. No current parameter should change until historical simulation and controlled shadow-mode evidence justify it.

**RESEARCH QUESTION:** Which combination of smoothing, threshold, confirmation, hysteresis, and cooldown gives meaningful drawdown reduction with acceptable conversion frequency, cost, and missed-event risk across representative BTC regimes?

## 2. UStack Product Principle

UStack is Bitcoin savings with built-in downside protection. PriceShield is strategically important because it differentiates UStack from a normal Bitcoin wallet: the product attempts to manage treasury downside while students continue using a simple savings experience.

PriceShield must remain an operational risk-management feature, not a promise of loss avoidance. It is not insurance, not a regulated investment protection product, not a price prediction system, and not a guarantee that individual users avoid losses. The existing architecture indicates that it is a **shared treasury-level mechanism**, not a per-user hedge of each balance.

The student experience should remain simple. Volatility models, price-source voting, hysteresis, execution status, and reconciliation belong in infrastructure and operator surfaces. User-visible copy should say only what the system can prove, such as that UStack may move available shared treasury funds according to rules and that this does not guarantee protection.

## 3. Current PriceShield Architecture

### 3.1 Execution path

**CURRENT IMPLEMENTATION:**

1. `src/server.ts` calls `startPriceLoop()` at server startup.
2. `src/lib/api/price-loop.server.ts` calls CoinGecko's `simple/price` endpoint for `bitcoin` in `usd,zmw`.
3. A successful response is inserted into `btc_prices` with the database timestamp.
4. If the request fails, the loop reads the latest stored USD price. If none exists, it returns zero and does not evaluate protection.
5. A valid price is passed to `evaluateProtection(priceUsd)`.
6. `src/lib/api/protection.service.ts` reads the first row of `treasury_state`.
7. The service may update the BTC high-water reference, start/cancel a pending action, or execute a swap.
8. `src/lib/api/treasury.server.ts` performs the Blink intra-ledger swap and returns a provider transaction identifier or a no-op marker.
9. The protection service updates `treasury_state`, inserts `treasury_transitions`, writes `activity_logs`, and sends notifications.

### 3.2 Data and control surfaces

- `btc_prices`: stored BTC/USD and BTC/ZMW observations with `fetched_at`.
- `treasury_state`: one shared state row containing `current_mode`, reference and protection prices, pending action and timer, last transition, wallet IDs, `auto_swap_enabled`, and `operations_frozen`.
- `treasury_transitions`: transition history with prices and Blink transaction ID.
- `activity_logs`: execution, failure, timer, and transition events.
- `price_protection`: per-user `enabled`, `threshold_pct`, and `asset_state` settings exposed by user APIs.
- `treasury-api.server.ts`: authenticated admin status, dashboard, and control endpoints.
- `priceprotection.functions.ts` and mobile REST: per-user settings endpoints. These settings are not read by `evaluateProtection` and do not control the shared treasury state.

## 4. Current PriceShield State Machine

The actual state is represented mainly by `treasury_state.current_mode` plus `pending_action`.

### 4.1 Initialization

**CURRENT IMPLEMENTATION:** If no treasury state exists, the first valid price creates BTC mode with `reference_price_usd = current price` and `protection_price_usd = current price * 0.98`. That tick performs no evaluation.

**Failure behavior:** A database failure is caught by the outer evaluator and logged. The next loop tick retries.

### 4.2 BTC mode, no pending action

**Entry:** Initialization or successful recovery to BTC.

**Reference behavior:** If the current price is above the stored reference, the reference is immediately raised to the current price and the protection price is recalculated as 98% of it. The reference never moves down while in BTC mode.

**Trigger:** `currentPriceUsd <= protection_price_usd`.

**Exit:** A protection timer starts, or the state remains BTC if the threshold is not reached.

### 4.3 BTC mode, protection pending

**Stored state:** `pending_action = 'protect'`, `pending_started_at = NOW()`.

**Confirmation:** Each later evaluation checks elapsed wall-clock time. After at least five minutes, the service calls `executeProtect` if the price is still at or below the protection line.

**Cancellation:** A price above the protection line clears the pending action and timer.

**Restart behavior:** The timer survives a process restart because its start time is in PostgreSQL. The worker does not otherwise record observations during the interval; it evaluates only when another tick arrives.

### 4.4 Protection execution

**External action:** `swapBtcToUsd()` queries Blink balances and attempts to move 100% of the main BTC wallet to the main USD wallet.

**Success condition:** The Blink response must contain a result that is not `FAILURE`. The returned transaction ID is recorded. `unknown-tx` is possible when Blink reports success without an ID.

**No-op behavior:** A zero BTC balance returns `noop`; a balance below 1,000 sats returns `noop-low-balance`. The service logs that no swap occurred and returns without changing treasury mode.

**State update:** After a non-no-op return, the service sets `current_mode = 'usd'`, clears the pending timer, records transition price/time, inserts a transition, notifies enabled users, and logs the conversion.

**Failure behavior:** A thrown swap error is logged, the pending action is cleared, and mode remains BTC. This is fail-closed with respect to claiming protection, but the action is not retained for automatic retry during the next tick.

### 4.5 USD mode, recovery pending

**Trigger:** `currentPriceUsd > protection_price_usd`. This is the same line used for protection entry, not a separate recovery threshold.

**Stored state:** `pending_action = 'recover'`, `pending_started_at = NOW()`.

**Confirmation:** The price must remain above the line until five minutes have elapsed across subsequent evaluations.

**Cancellation:** A price at or below the protection line clears the recovery timer.

### 4.6 Recovery execution

**External action:** `swapUsdToBtc()` moves the full USD wallet balance into BTC.

**Success condition:** Blink must return a result that is not `FAILURE`. The function returns the literal `recovered`, rather than a provider transaction ID.

**No-op behavior:** A zero USD balance returns `noop`, and the service leaves the state in USD with the pending action intact.

**State update:** On a non-no-op return, the service sets BTC mode, sets the new reference to the current price, sets protection to 98% of that price, records a transition and logs/notifies recovery.

**Failure behavior:** Errors clear the pending action and leave USD mode unchanged.

## 5. Current Implementation Findings

### Verified facts

- Price decisions use BTC/USD only. BTC/ZMW is stored for valuation and transaction exchange-rate records but does not drive protection decisions.
- CoinGecko is the only source used by the server price loop and user price function.
- The background loop starts at server boot and uses an immediate tick followed by a fixed 60-second interval.
- The database timestamp is generated on insert; provider response time is not separately captured.
- The current reference is a one-sided high-water mark in BTC mode.
- The threshold is exactly 2% below the stored reference.
- Confirmation is a persisted five-minute elapsed-time timer, not five confirmed consecutive observations.
- `auto_swap_enabled` is required; when disabled, pending actions are cleared.
- `operations_frozen` is exposed and blocks money-movement entry points, but the current PriceShield evaluator itself does not call `assertOperationsOpen`.
- Main and USD balances are read from Blink at execution time. User liabilities remain in the internal wallet/vault ledger.
- Blink swaps are intra-ledger provider operations, not user-level ledger transfers.
- PriceShield records activity and transition evidence but does not maintain a dedicated execution-attempt or reconciliation record.
- The application starts the price loop once per process through an in-memory `started` flag. There is no database lease or distributed worker lock visible in the inspected code.
- Existing tests cover the auto-swap kill switch but do not cover the full timer, duplicate worker execution, provider partial success, stale price, feed disagreement, or crash-after-swap paths.

### Important architectural discrepancy

The per-user `price_protection` table has a default threshold of 20%, while the shared protection service hardcodes 2%. The per-user threshold and asset state are exposed through APIs but are not used by the treasury evaluator. This is confusing product surface area and should be clarified before V2; it must not be silently interpreted as a working individual protection policy.

## 6. Current Risks and Weaknesses

**PROBLEM: Single-source observations.** One CoinGecko response can contain a transient exchange spike, stale cache, API anomaly, or methodology change. A five-minute timer does not identify whether the source itself is wrong.

**PROBLEM: Fixed 2% threshold.** Two percent can be ordinary intraday BTC noise during high-volatility periods and can be too slow or too sensitive in different regimes. It also ignores fees, spread, slippage, and execution delay.

**PROBLEM: Same entry and exit line.** After protection, any price above the original line can begin recovery. This creates direct exposure to BTC/USD/BTC/USD oscillation near the boundary.

**PROBLEM: No cooldown.** After a successful conversion there is no explicit minimum time before another conversion can be considered.

**PROBLEM: High-water update can chase noise.** Every higher single observation raises the reference immediately. A spike can raise the future trigger and create an artificial downside signal when the spike reverses.

**PROBLEM: Confirmation is time-only.** The timer uses a persisted start time, but does not require a minimum number of valid observations, a smoothed price, a source-consistency check, or a volatility condition.

**PROBLEM: Provider execution reality.** The trigger price is not the execution price. Blink balance queries and swap execution can be delayed; provider fees, spread, liquidity, and returned transaction identity are not incorporated into a decision record.

**PROBLEM: External action and local state are separate.** A successful Blink swap followed by a database failure can leave the provider in a new currency mode while PostgreSQL still says BTC. The reverse case, where local state changes without a confirmed external swap, is prevented in the normal synchronous path but remains dependent on correctly interpreting Blink's response.

**PROBLEM: No partial-execution model.** The code treats the swap as a success/failure result and has no explicit state for partial fill, unknown outcome, timeout-after-submit, or delayed provider finality.

**PROBLEM: Duplicate worker risk.** Two server processes can read the same pending state and both reach execution. There is no database compare-and-set claim immediately before the external swap.

**PROBLEM: Recovery reference can ratchet downward.** After recovery, the current price becomes the new reference even if it is below the old BTC high-water mark. This may be a deliberate reset, but it can make later declines invisible relative to the prior peak.

**PROBLEM: Failures clear intent.** Swap failure clears the pending action, so a persistent provider outage requires a new threshold crossing to start confirmation again.

**PROBLEM: Monitoring is incomplete.** Logs and admin snapshots exist, but there is no dedicated alert delivery, execution reconciliation, stale-feed alert, provider transaction polling, or owner/escalation workflow.

## 7. PriceShield V2 Design Principles

**RECOMMENDATION:** V2 should follow these principles:

1. Never make a decision from an invalid, stale, or unexplained price.
2. Detect sustained downside, not ordinary single-tick noise.
3. Keep the reference conservative: it may rise with credible strength, but must not fall merely because price declined.
4. Separate protection entry from recovery exit.
5. Make every external action durable, claimable, idempotent, and reconcilable.
6. Treat uncertain provider outcomes as uncertain, never as confirmed protection.
7. Keep the user experience simple and the operator evidence detailed.
8. Keep current production parameters untouched until simulation and shadow-mode evidence are reviewed.
9. Prefer a small understandable model over a complicated model that cannot be monitored or explained.

## 8. Price Normalization Design

### Current implementation

The decision uses the raw USD value returned by CoinGecko. No median, moving average, TWAP, source quorum, outlier rejection, or explicit freshness gate exists in the price loop.

### Recommendation

For the current architecture, use a normalized BTC/USD decision price built from:

- at least three independent reputable spot/index sources where operationally practical;
- timestamp and age validation for every source;
- a median across valid sources;
- rejection of sources outside a bounded deviation from the median;
- a short rolling median or robust moving average over valid normalized observations.

A practical first design is a source median followed by a short-window rolling median. This is easier to reason about and less sensitive to spikes than a raw price, while avoiding the complexity and assumptions of a full market microstructure model. The raw source values should still be stored for investigation.

**RESEARCH QUESTION:** Compare source median, rolling median, TWAP, and exponential smoothing against historical and replayed incident data. Measure delay introduced, false triggers, missed rapid declines, and source disagreement frequency.

BTC/ZMW should remain a user-facing valuation and Mobile Money conversion input. It should not influence a BTC/USD treasury hedge decision unless a documented treasury exposure model proves that local-currency risk is part of the target being protected.

## 9. Reference Price Design

### Current implementation

In BTC mode, any higher observed USD price immediately becomes the reference. The reference does not decrease until a recovery completes, at which point it resets to the recovery price.

### Recommendation

Use a persisted high-water reference based on normalized/smoothed prices, not raw ticks. Permit upward movement only after a credible confirmation window or controlled ratchet. Do not lower the reference during a decline. After recovery, do not automatically discard the prior high-water mark without an explicit policy decision.

Two viable policies should be simulated:

- **Conservative high-water:** retain the prior high-water reference through USD mode and require a new confirmed high to ratchet it.
- **Regime reset:** set a new reference only after confirmed recovery plus a stabilization period, with a floor tied to the prior reference.

The conservative high-water policy better preserves downside recognition but may trigger more protection after a long recovery failure. The regime-reset policy reduces stale references but can forgive a genuine long-term decline too quickly.

## 10. Downside Detection Design

### Current implementation

`protection_price = reference * (1 - 0.02)`, recalculated when the reference rises. The current price is compared directly to that number.

### Recommendation

Use a bounded hybrid threshold:

$$
T_{entry} = \max(T_{min}, \min(T_{max}, T_{base} + k \cdot \sigma_{annualized,window}))
$$

where $T_{base}$ is the candidate baseline percentage and $\sigma_{annualized,window}$ is a volatility estimate converted consistently to the decision horizon. The formula is a design concept, not an approved parameter set.

A hybrid model retains an understandable baseline while avoiding a threshold that is absurdly tight in high-volatility periods or excessively loose in calm periods. Minimum and maximum bounds are mandatory. The exact values, volatility window, and coefficient must be selected by simulation, not intuition.

An alternative fixed-threshold V2 should also be simulated as a control. Dynamic behavior is justified only if it improves false-trigger and protection-effectiveness metrics without causing unacceptable delay or conversion frequency.

## 11. Confirmation Design

### Current implementation

A threshold crossing starts a five-minute persisted timer. A later tick executes after five minutes if the raw current price remains beyond the line. A single recovery observation above the line starts the analogous timer.

### Recommendation

Confirmation should require both:

- elapsed persistence over a candidate time window; and
- a minimum count of valid normalized observations supporting the direction.

A candidate entry should be cancelled when the smoothed price recovers inside the entry band, or when source disagreement/staleness makes the evidence invalid. A single extreme observation should never be sufficient. Confirmation windows should be tested against flash crashes separately from slow declines; the objective is to reject wicks without making protection useless during sustained falls.

The existing five-minute value must remain unchanged until replay testing determines whether it is too short, too long, or adequate under normalized inputs.

## 12. Hysteresis Design

### Current implementation

Protection and recovery use the same stored `protection_price_usd` line. There is no separate recovery threshold.

### Recommendation

Use two thresholds:

- entry when price falls below the reference by the configured entry distance;
- recovery only after price rises above the entry line by a separate recovery buffer.

Conceptually:

$$
T_{recover} = T_{entry} \cdot (1 + H)
$$

where $H$ is a positive hysteresis buffer selected through simulation. The recovery line must not be lower than the entry line. This prevents BTC -> USD -> BTC -> USD loops caused by prices oscillating around one boundary.

Hysteresis should apply to normalized/smoothed prices and should interact with cooldown and confirmation rather than replacing them.

## 13. Cooldown Design

### Current implementation

There is no explicit post-execution cooldown.

### Recommendation

Start a cooldown only after external execution is confirmed and local state is durably recorded. During cooldown:

- remain in the executed mode;
- do not start the opposite conversion;
- continue collecting prices and evaluating data quality;
- keep monitoring continued downside or recovery;
- alert operators if the market moves materially while the treasury remains in the current mode.

The cooldown should end based on evidence, not an arbitrary number: enough observations to establish that the market is no longer in an execution-uncertain transition, plus any provider settlement requirements. A maximum operational cooldown should exist so the system cannot remain blocked indefinitely without an alert.

**RESEARCH QUESTION:** Simulate cooldown candidates against rapid recovery, continued decline, sideways markets, and repeated threshold crossings. Compare avoided churn against missed recovery benefit.

## 14. Recovery Design

### Current implementation

In USD mode, a price above the same protection line starts a five-minute recovery timer. Successful recovery sets the new reference to the current price.

### Recommendation

Recovery should require:

1. cooldown completion;
2. a normalized price above the separate recovery threshold;
3. persistence and observation-count confirmation;
4. acceptable source agreement and freshness;
5. sufficient USD liquidity and provider readiness;
6. no unresolved prior execution or reconciliation incident.

After recovery, reference establishment should follow the selected high-water/regime policy. A single price spike should not define a new reference.

## 15. Execution and Liquidity Design

### Current implementation

Protection and recovery sweep the full relevant Blink wallet. The code checks balance and provider response status, but does not model expected spread, slippage, fees, execution delay, partial fill, or minimum trade constraints beyond a 1,000-sat BTC no-op threshold.

### Recommendation

Before execution, record a decision snapshot containing normalized price, raw source evidence, reference, threshold, volatility, confirmation history, balances, and configuration version. At submission, create a durable execution intent with a unique idempotency key. After submission, record provider transaction ID, response status, observed balances, timestamps, and any fee/amount information available.

Do not execute if:

- the price evidence is stale or sources disagree beyond the approved bound;
- the estimated trade is below provider minimum;
- required liquidity is unavailable;
- there is an unresolved execution intent for the same state transition.

If provider support for partial execution or status polling is limited, V2 must represent the outcome as `unknown` and require reconciliation rather than assuming success or failure.

The trigger price is only a decision price. The user-facing and operator-facing record must distinguish trigger price, submission time, execution price if known, amount moved, provider fee, and final mode confirmation.

## 16. Failure-Safe Design

| Failure | V2 behavior | Intervention |
| --- | --- | --- |
| Price API outage | Keep current mode; do not start or complete a decision. Use last data only for display, never as fresh evidence. | Alert after freshness budget; investigate provider. |
| Stale price | Reject for decisions and mark feed stale. | Freeze automated transitions if the stale period exceeds policy. |
| Invalid/non-positive price | Reject and log validation failure. | Alert on repetition. |
| Source disagreement | Reject the observation set or use only the valid quorum; never silently choose an outlier. | Operator review if persistent. |
| Blink outage before submit | Keep candidate/pending state with retry backoff; do not claim protection. | Alert after retry budget. |
| Insufficient liquidity | Keep current mode or use explicit waiting-liquidity state; do not claim movement. | Treasury top-up/operator review. |
| Swap rejection | Keep current mode, retain an auditable failed attempt, retry only under bounded policy. | Escalate after repeated failures. |
| Timeout after submit | Mark execution outcome unknown; poll provider and reconcile. Do not submit an unbounded duplicate. | Required if provider status cannot resolve. |
| Partial execution | Record actual amount and provider status; use a defined partial state. | Reconcile before opposite action. |
| Webhook delay/duplication | Treat webhook as an input to idempotent reconciliation; deduplicate by provider ID. | Escalate unresolved outcomes. |
| Database failure before submit | No external action should be submitted without a durable intent. Retry after database recovery. | Operator only if intent state is uncertain. |
| Database failure after submit | Preserve unknown state and reconcile provider balances/transactions before retry. | Required. |
| Server restart | Resume from persisted state and execution intents; acquire worker lease before work. | Keep automatic action paused if state is ambiguous. |
| Deployment | Drain/disable worker, preserve state, verify health and reconciliation before reopening. | Release gate required. |
| Duplicate worker | Database lease/CAS claim permits one executor; other worker observes the claim. | Alert on lease conflicts. |
| Network failure | Use bounded retries with idempotency; never infer outcome from timeout alone. | Escalate after retry budget. |

The central rule is: **never claim that the treasury is protected unless the external execution is confirmed and reconciled.**

## 17. Treasury and Ledger Integration

### Current implementation

User balances and vault balances are maintained in PostgreSQL wallets/vaults and transactions. Main and reserve provider balances are queried from Blink. PriceShield swaps the main Blink BTC/USD wallets and records treasury state, activity, and transitions. It does not debit or credit each user's internal ledger during a treasury conversion.

### Authority model

- User liabilities: PostgreSQL wallet/vault ledger.
- External main BTC/USD balances: Blink provider state.
- Reserve balance: reserve Blink wallet state.
- Protection mode and decision state: PostgreSQL `treasury_state`, subject to reconciliation with Blink.
- Event evidence: provider transaction records/webhooks plus PostgreSQL transition/activity records.

### Risks to control

A treasury swap does not by itself prove that internal liabilities are fully backed. The system must detect double-counted provider movements, missing transition records, negative or impossible balances, mode/provider mismatch, duplicate swaps, and provider/internal drift.

V2 should add a reconciliation report that compares expected currency position and provider balances with recorded execution intents, confirmed provider transactions, and treasury state. User ledger balances should never be edited as a side effect of a PriceShield mode change.

## 18. Price Feed Architecture

### Current implementation

- Provider: CoinGecko public API.
- Endpoint: `/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,zmw`.
- Frequency: immediate startup fetch, then 60-second interval.
- Timestamp: PostgreSQL `fetched_at` on successful insert; source timestamp is not retained.
- Precision: JavaScript numbers and PostgreSQL numeric columns; no explicit tick precision policy.
- Fallback: latest stored price on API failure; zero if no history exists in the background loop. The separate user price function has a hardcoded fallback of 105,000 USD and a ZMW conversion.
- Staleness: no decision-level freshness rejection in `price-loop.server.ts`.
- Outliers: none.
- Primary decision price: BTC/USD.
- BTC/ZMW: stored and used for user/payment valuation, not PriceShield decisions.

### Recommendation

Use source records with provider name, source timestamp, received timestamp, validity, and normalized value. Store rejected observations for diagnostics without allowing them into decisions. Make freshness an explicit policy. Preserve raw data long enough to replay incidents.

## 19. State Persistence Requirements

V2 requires durable state for at least:

- current mode;
- reference and entry/recovery thresholds;
- normalized price and source evidence used for the current decision;
- volatility estimate and configuration version;
- confirmation start and supporting observation count;
- cooldown start and deadline;
- execution intent ID and idempotency key;
- provider transaction ID and outcome state: pending, confirmed, failed, unknown, or partial;
- submitted/confirmed timestamps and observed amounts;
- last reconciliation result;
- worker lease owner and lease expiry;
- failure count, retry schedule, and operator acknowledgement;
- immutable transition and configuration audit history.

These are design requirements only. No schema change is authorized by this document.

## 20. Idempotency Requirements

Every transition attempt needs a deterministic unique key derived from the treasury state version, direction, and decision epoch. A worker must claim the intent using a database compare-and-set or lease before calling Blink. A second worker must not submit the same logical action.

Provider transaction IDs must be unique in local records. A timeout must resolve through provider lookup or operator reconciliation, not through blind resubmission. Replayed webhooks must be harmless. Local state may advance to protected/recovered only after the provider outcome is confirmed according to a defined evidence rule.

## 21. Reconciliation Requirements

Reconciliation should run independently of the decision loop and after every uncertain execution. It should compare:

- recorded execution intents;
- Blink transaction IDs and statuses;
- BTC and USD wallet balances before and after execution;
- treasury mode and transition history;
- expected amounts after fees and provider conversion;
- current user liabilities and reserve policy;
- duplicate, missing, delayed, or contradictory provider events.

Outcomes should be `reconciled`, `unresolved`, or `drift`. `unresolved` and `drift` must block opposite-direction automation and create an operator alert. A successful local database update without provider evidence is not reconciliation.

## 22. Monitoring and Alerting Requirements

The existing admin status/dashboard and `/api/operations-health` provide a useful operational snapshot, but they are not alert delivery.

V2 monitoring should alert on:

- stale or invalid price feeds;
- source disagreement;
- pending confirmation older than policy;
- execution intent stuck in pending or unknown;
- Blink rejection, timeout, insufficient liquidity, or partial result;
- provider/local mode mismatch;
- missing or duplicate transition evidence;
- repeated protection/recovery attempts;
- cooldown exceeded;
- reserve and main balance anomalies;
- ledger/provider reconciliation drift;
- worker lease conflicts or absent worker heartbeat.

Each alert needs a severity, owner, notification destination, escalation deadline, and runbook action. Metrics should include decision count, candidate count, execution count, false-trigger count, failed attempts, time-to-confirm, time-to-reconcile, provider latency, and conversion cost.

## 23. Historical Simulation Requirements

Before changing current parameters, build a replay harness using historical BTC/USD data with realistic timestamps and configurable observation intervals. Include a source-noise model and an execution-cost model. Replay at minimum:

- normal market conditions;
- slow declines;
- rapid crashes;
- flash crashes and wicks;
- rapid recoveries;
- sideways markets;
- high-volatility periods;
- low-volatility periods;
- repeated 2% movements;
- repeated threshold crossings;
- overnight or low-liquidity gaps;
- feed outages and delayed observations.

The harness must compare current behavior against candidate V2 variants without changing production code or enabling PriceShield.

## 24. Recommended Experiments

Run these as offline experiments first:

1. Raw CoinGecko-like series versus source median.
2. Raw price versus rolling median and TWAP.
3. Fixed 2% threshold versus bounded hybrid threshold.
4. Five-minute confirmation versus observation-count plus time confirmation.
5. Same-line recovery versus hysteresis buffers.
6. No cooldown versus cooldown candidates.
7. High-water retention versus post-recovery reset policies.
8. Normal execution assumptions versus fee/spread/slippage/delay scenarios.
9. Single worker versus duplicate-worker and crash simulations.
10. Stale, missing, contradictory, and outlier price-source replays.

Measure at least:

- protection trigger count;
- false trigger count;
- missed downside events;
- average drawdown before protection;
- drawdown after protection;
- time spent protected;
- unnecessary conversions;
- re-entry count;
- conversion frequency;
- estimated fees, spread, and slippage;
- protection effectiveness;
- recovery effectiveness;
- time to confirmed execution;
- unresolved execution rate;
- time to reconciliation;
- maximum and average user-liability exposure during unresolved states.

No configuration should be called best without confidence intervals or equivalent regime-by-regime comparison.

## 25. Parameters That Must NOT Be Changed Until Tested

The following current behavior must remain untouched during this research phase:

- approximately 2% downside threshold;
- five-minute confirmation period;
- current recovery timing;
- current treasury swap behavior;
- current Blink integration;
- current ledger and user balance behavior;
- current database schema;
- current PriceShield enablement state;
- current deployment state.

The per-user `threshold_pct` API should also not be reinterpreted as controlling shared PriceShield until product and architecture ownership are explicitly decided.

## 26. Open Questions

1. Is PriceShield intended to protect the whole main treasury or only a defined allocatable fraction?
2. What exact provider/index sources are acceptable, and what independence standard applies?
3. Does Blink expose sufficient transaction status, fees, amounts, and lookup APIs for reconciliation?
4. What is the authoritative completion signal for each swap direction?
5. Should a failed action retain its candidate state for bounded retry rather than reset?
6. What currency exposure is actually being protected: BTC/USD value, BTC/ZMW value, or provider liquidity?
7. Should the old high-water mark survive a confirmed recovery?
8. What minimum/maximum trade size and reserve floor apply to treasury conversions?
9. Who owns intervention, alert acknowledgement, and final go/no-go decisions?
10. What legal and compliance review is required for the product's downside-protection language?
11. Should per-user Price Protection settings be removed, renamed, or connected to a future product that is genuinely implemented?
12. What historical dataset and execution-cost assumptions will stakeholders approve?

## 27. Pilot Readiness Requirements

A supervised student pilot must keep current PriceShield automation disabled unless all of the following are explicitly approved:

- documented treasury exposure and limits;
- validated database state and backups;
- provider credentials and wallet ownership confirmed;
- daily provider/liability reconciliation;
- operator freeze procedure tested;
- clear handling for unknown or failed swaps;
- monitoring endpoint reviewed by a human operator;
- incident and rollback runbook;
- restricted cohort and low balances;
- pilot owner and escalation contact;
- user copy reviewed to avoid insurance or guarantee claims.

A shadow-mode replay or observation period should precede any automated execution. Shadow mode records decisions without submitting swaps.

## 28. Public Launch Requirements

Public operation requires, at minimum:

- independent security review of auth, admin, worker, provider, and reconciliation paths;
- formal accounting and custody review;
- tested backup restore and disaster recovery;
- multi-source price and stale-data controls;
- durable execution intents, idempotency, provider status resolution, and reconciliation;
- alert ownership, on-call escalation, and incident drills;
- legal/compliance review of custody, payments, KYC, and PriceShield claims;
- provider certification and production failure testing;
- documented limits, reserve policy, fee/slippage policy, and customer disclosures;
- evidence from historical simulation and shadow-mode operation;
- leadership risk sign-off before enabling public funds movement.

## 29. Final Recommended Architecture

PriceShield should become a conservative, treasury-level risk-control service for UStack's Bitcoin savings product. Its simplest responsible future form is:

1. Collect and retain several validated BTC/USD observations.
2. Derive a robust normalized decision price and short smoothing layer.
3. Maintain a durable, conservative high-water reference.
4. Apply a bounded threshold whose fixed or volatility-adjusted form is chosen by replay evidence.
5. Require persistent multi-observation confirmation.
6. Execute through a durable, single-worker, idempotent intent.
7. Confirm the Blink result and reconcile balances before claiming a mode change.
8. Use separate recovery hysteresis and a post-execution cooldown.
9. Pause on stale data, provider uncertainty, liquidity failure, or accounting drift.
10. Present users with simple, honest language and operators with detailed evidence.

This preserves UStack's identity while avoiding a naive trading bot. PriceShield should not attempt to predict Bitcoin or promise perfect downside avoidance. It should provide a measured, auditable attempt to reduce treasury exposure to sustained downside, with failures visible and automation disabled whenever the system cannot prove what happened.

## Audit Deliverable Summary

### Files inspected

- `src/lib/api/protection.service.ts`
- `src/lib/api/price-loop.server.ts`
- `src/lib/api/treasury.server.ts`
- `src/lib/api/reserve.server.ts`
- `src/lib/api/price.functions.ts`
- `src/lib/api/treasury-api.server.ts`
- `src/lib/api/webhook-handlers.server.ts`
- `src/lib/api/recovery.server.ts`
- `src/server.ts`
- `scripts/setup-db.ts`
- `src/lib/api/priceprotection.functions.ts`
- `src/lib/api/mobile-rest.server.ts`
- `tests/withdrawal-concurrency.integration.test.ts`
- `USTACK_MONITORING_CHECKLIST.md`
- `USTACK_PILOT_OPERATIONS_RUNBOOK.md`

### Current behavior

A 60-second CoinGecko loop stores BTC/USD and BTC/ZMW, then uses raw BTC/USD to evaluate a persisted shared treasury state. A 2% high-water decline starts a persisted five-minute timer. A confirmed non-no-op Blink swap changes mode and records local evidence. Recovery uses the same threshold and timer, with no hysteresis or cooldown.

### Major problems discovered

Single-source/raw observations, no explicit staleness or outlier policy, same-line recovery, no cooldown, high-water sensitivity to spikes, no duplicate-worker claim, incomplete external/local atomicity, no partial/unknown execution model, and incomplete provider reconciliation and alerting.

### Proposed V2 architecture

Validated multi-source normalized price, short robust smoothing, conservative high-water reference, bounded hybrid threshold selected by simulation, time-plus-observation confirmation, separate recovery hysteresis, cooldown, durable execution intents, provider confirmation, reconciliation, and fail-closed monitoring.

### Unresolved questions

Provider status capabilities, treasury exposure scope, source independence, high-water reset policy, execution cost assumptions, alert ownership, legal/compliance requirements, and the intended role of the separate per-user Price Protection API.

### Should current implementation remain untouched until simulation?

**Yes.** The current PriceShield code, parameters, schema, treasury logic, provider integration, and enablement state should remain untouched while this specification is reviewed and historical replay experiments are designed and run.

### Exact next step

Approve this specification and define the historical BTC/USD dataset, source-noise model, execution-cost assumptions, and evaluation windows. Then build an offline replay/simulation harness outside the production decision path. Compare the current algorithm with V2 candidates in shadow mode; do not modify or enable production PriceShield until the results, reconciliation design, and operational ownership are approved.
