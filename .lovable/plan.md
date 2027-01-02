# Payment finalisation and inventory consistency — revised plan

Architecture accepted in principle only. No implementation, provider creation, publishing, configuration, emails, transactions or historical changes authorised. Preserve pricing/weights/exact variants, CSV/design, Media Library, sequential uploads and all holds. POS payment-stage holds remain separately reviewable.

Confirmed code defects: D1/T2 skip Paid recovery/unchecked writes; D3/D4 ignore holds/permit negative online stock; payment verification lacks amount/currency/account/signature/IP checks; D2 duplicates/misconfigured sends. P0/High. T1 checkout identity P1/High; D5 alert uniqueness/recovery and T3 POS duplicate messages P1/Medium. Not reproduced incidents; retain one-deduction guard. August explanation accepted: no further investigation/repair.

## Precise reservation policy

| State | Protective allocation / safe exit |
|---|---|
| Abandoned before provider request | No browsing hold; prepared checkout holds 15 minutes. Release when locked creation state proves no request attempted. |
| Creation uncertain | Protect beyond expiry; recover binding/investigate, never blindly create again. |
| Created but abandoned | Hold to deadline; release only after authoritative terminal-unpaid reconciliation. |
| Definitively failed/cancelled | Verified terminal outcome releases once under lock; retain history, reconcile any later success. |
| Processing at expiry | Keep protection/checking, prevent another chargeable attempt. |
| Completed awaiting settlement | Protect until consumption or paid-exception resolution. |
| Temporary/extended Ziina outage | Protect, retry and escalate; never timeout-only release. |

Recheck on event/return and expiry; delays 1, 2, 5, 10, 15 minutes, then hourly recovery episodes, respecting retry-after. Unknown creation/paid exceptions show immediately; warn 15 minutes overdue, prominently escalate at 60 minutes; daily unresolved review. Proposed timings, not provider guarantees.

Admin investigation compares authoritative identity/merchant/amount/currency/reference and tender evidence; records reason/action. Confirmed unpaid releases, paid allocates or remains exception; uncertain cannot be falsely resolved. No automatic refund/charge.

One active chargeable attempt per shopper checkout context prevents repeated abandonment multiplying holds. Changed basket cannot bypass unresolved earlier payment. Explicit new purchase after safe resolution is allowed. No IP/email-wide blocking: shared internet/repeat customers independent. New cookies/devices can bypass context deduplication; global abuse prevention not guaranteed. Custom limits require separate approval.

## Paid multi-line shortage

No partial automatic deduction. Lock all relevant stock; keep own allocations and protect remaining free units as paid-exception holds, excluding other orders. Adjust one order/variant/location allocation, never double count. Entire order ledger unchanged. Available items stay protected/visible until explicit authorised resolution or full atomic retry. Audited resolution cannot invent payment/stock/fulfilment; no automatic refund.

## POS payment-stage proposal — separate approval

Propose five minutes (within 3–5). Proceed to payment checks/holds Shop units before card/cash, bound to existing sale ID/register/staff; no browsing holds or extra routine assistant step, only discreet countdown.

Persist tender-start before instructing acceptance. Refresh resumes server sale/hold/tender state. Posting consumes own hold; confirmed no-tender cancellation releases. Expiry/interruption with possible tender or processing keeps protection pending authorised reconciliation. Never repeat external payment. Changed basket revalidates; preserve receipt retrieval/duplicates, VAT/discounts/rounding. Without this addition, final stock checks cannot eliminate paid-before-posting conflict. Phase 3 conditional.

## Checkout/provider identity

Server-issued shopper cookie plus Cloud checkout-context/generation and canonical basket/customer/shipping/payment fingerprint converge simultaneous first submissions across tabs. Browser retains retry identity; server locks/unique constraints enforce it. Cross-tab notices optional. Intentional later purchase gets new generation after previous outcome safe.

Persist request-start/reference before POST. Test provider creates once, response lost/local binding fails, two tabs retry: no second independent creation. operation_id support is unproven. If safe retry/lookup absent, retain uncertainty/stock; recover documented PAYMENT_INTENT_ID return or authenticated webhook only after authoritative fields match unique stored reference/merchant/amount/currency. Otherwise authorised Ziina-record investigation; inability to recover safely can block release.

Mode comes from trusted persisted creation configuration/documented test request flag, not domain or assumed GET test field. Verify supported returned evidence in Phase 0; bind account/amount/currency/environment and forbid crossover.

## Local notification responsibility

Independent customer/internal tasks retain identity, state, attempts, last/next attempt, failure, supported send/message ID, uncertain acceptance and resend history in order-linked metadata. No custom email queue.

Stopped before request: resume unsent. During request: uncertain, reconcile first. Accepted but local save failed: recover same-key accepted send/IDs, not new send. SDK 0.20 documents accepted-send lookup during upload-slot request; helper must retain returned IDs. Retention/absence guarantees need verification: no log does not prove unsent, ambiguity stays visible.

Active managed notify.tallentirehouse.com sender/branding/helper reused; independent customer and info@tallentirehouse.com notices; contact recipient unchanged. Logs/idempotency/signed bounce/complaint/suppression supported; delivered/opened unavailable. Bounded retries respect retry-after/suppression. Manual resend intentional/authorised/audited; no exactly-once inbox guarantee or external tests.

## Workflow capabilities, costs and independent recovery

Use App Workflows SDK 1.5: ctx.step durable execution, sleepUntil deadlines, startRun stable keys/getRun. Cloud responsibility independent of engine progress. SDK currently absent; Phase 0 verifies integration without unrelated Zod upgrade.

Evidence: workflows list reports workspace 0/20,000 scheduled starts/month, app 0; allowance spans apps. Person/event/app starts excluded. Waits/retries/resumptions are operations, not scheduled starts, but execution is not free. No separate effective event quota confirmed. SDK RunLimitReachedError exists: handle refusal, never assume unlimited operation.

| Catch-up | Starts/30 days | Missed-event/start latency |
|---|---:|---|
| Hourly baseline | 720 | Next hourly slot plus offset |
| 15-minute alternative | 2,880 | Next 15-minute slot/offset |

Both fit; alternative has 4× idle starts, not necessarily 4× total cost. Event/deadline runs primary. Current minimum five minutes; hourly offset up to five minutes. Scheduled runs only after publish. No unnecessary polling/cron. Usage-dependent Cloud/execution/provider/email costs: no verified per-run monetary estimate.

SDK: step 2-minute default/10-minute maximum; 128 MB isolate; result 1 MiB/input 2 MiB; recommend under ~1,000 operations, not hard cap. Default one attempt; configured maxAttempts includes first, fixed/exponential backoff. Global retry/run-duration cap unconfirmed. Event/approval wait 1 minute–365 days; no inferred sleep lifetime SLA. Each start/read/cancel/deliver API 100/second/project.

Published run remains on original version after deployment: retain previous code/helpers while open. Preview save cancels runs. Unfinished-run retention SLA unknown. Persist responsibility before start; expired leases/bounded recovery generations reclaim never-start/stopped runs idempotently. Limits/outages leave holds/evidence intact; restore service/budget and retry, never bypass quota.

Sources: project scheduled-run guidance/CLI; SDK workflows.md, steps.md, runs-api.md, durable-operations.md; email SDK README/types/managed guides. Provider sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhook](https://docs.ziina.com/api-reference/webhook). Cost/retention/cap uncertainties remain Phase 0 gates.

## Compact independent health

Admin read-only health computes last successful recovery, overdue execution, oldest critical task, unresolved payments/reservations and failed notifications from Cloud, without workflow execution. Proposed overdue: hourly 75 minutes; 15-minute 30 minutes. Include failed/unstarted run, expired lease/start error. Platform-recorded workflow failure health adds independent signal. When app/Cloud/admin unavailable, no autonomous alert guarantee; external monitoring needs separate approval.

## Phases and evidence gates

Each phase requires separate permission to proceed, scope diff, tests/state evidence, unchanged commercial/media baseline and rollback check. Additive schema only, RLS/server-only financial grants; no historical repair. Common rollback: stop new initiation, retain evidence/holds/recovery, never restore unsafe logic/erase evidence/replay deductions.

| Phase | Scope / affected functionality / schema | Dependency, acceptance tests and rollback |
|---|---|---|
| 0 | Provider/platform/cost/baseline/design gates; no schema | Verify retry/auth/expiry/mode/trusted IP and documented limits; decide POS. Evidence-backed design; no implementation rollback. |
| 1 | Checkout ownership/atomic order-lines-snapshots, unique attempts/binding/payment evidence/recovery metadata | Phase 0; two-tab/lost-response/write-failure tests. No payment before complete save/holds. Stop initiation, retain evidence. |
| 2 | Settlement/shared availability/expiry; hold lifecycle/exception allocation; website/POS posting/transfers/corrections | Phase 1; last-unit/own-hold/outage/shortage races, no partial deduction/negatives/theft. Keep protective recovery. |
| 3 | POS receipt recovery; optional payment-stage hold/tender metadata | Phases 1–2 and separate POS approval; card race/refresh/cancel/duplicates, no extra routine steps. Stop new tender, reconcile active stages. |
| 4 | Notification metadata, workflows/unique threshold event | Phases 1–2/provider/sender gates; interrupted/uncertain acceptance, never-start/stopped-run tests. Retain responsibilities/run versions; drain before pause. |
| 5 | Orders Attention Required/health/actions/audit | Phases 2–4; stale heartbeat/permissions/retry tests. No false financial resolution/POS admin access. UI rollback retains responsibility/audit. |
| 6 | Comprehensive isolated acceptance; no commercial schema | Prior phases; all cases and fingerprints pass. Clean exact fixtures, failures block release. |
| 7 | Separately approved production configuration/activation/checks | All gates; merchant/sender/webhook/IP/workflow readiness and monitored rollout. Stop new checkout, continue reconciliation. |

Attention Required shows order/time, verified payment, inventory/customer/internal states, exception/action; prominent only unresolved. Admin recheck/stock or notification retry/location review/reasoned resolution uses same guarded path, audited. POS-only gets inventory/tender information, no shopper personal data/payment administration.

Settlement: authoritative Ziina reread, separately committed payment evidence; locked full allocation/ledger/deduction/hold consumption/follow-up responsibility or paid exception. Check all writes; resume incomplete work, never regress Paid. Two successful provider payments both recorded, only one deduction/fulfilment; prominent audited extra-payment exception, no automatic refunds/charges.

Threshold unchanged: paid non-test website totals including shipping, UAE calendar year from 1 January 00:00 UTC+4, latest saved conversions, rounded USD >102,000. Report methodology separately, no tax/rate/period changes.

## Acceptance and release boundaries

Retain original races/repeated/out-of-order events; payment/stock/line write failures; both send failures/missing sender; response-loss retry; online/online and online/POS last unit; own hold; expiry/delayed/late payments; POS duplicates; threshold races/admin retry.

Add Ziina expiry/extended outage, never-start/stopped recovery, deployments during checkout/settlement, two tabs/lost intent response, two successes/one order, multi-line shortage, POS card race/refresh, email accepted/local save failure, allowance/execution refusal.

Real concurrent isolated operations where practical, provider simulations/Ziina test mode. Show order/payment/inventory/hold/ledger/task states/counts, messages/permissions and baseline reconciliation. No real charge/refund/PIN change, existing-order modification or external email. Release separately approves configuration/publish/activation/post-activation checks. Ziina registration overwrites account URL: never redirect live notifications to development. All readiness gates before real payments.
