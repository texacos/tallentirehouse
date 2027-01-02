# Payment finalisation and inventory consistency — revised plan

Architecture accepted in principle only. No implementation, provider creation, publishing, configuration, emails, transactions or historical changes authorised. Preserve pricing/weights/exact variants, CSV/design, Media Library, sequential uploads and all holds. POS payment-stage holds remain separately reviewable.

Confirmed code defects: D1/T2 skip Paid recovery/unchecked writes; D3/D4 ignore holds/permit negative online stock; payment verification lacks amount/currency/account/signature/IP checks; D2 duplicates/misconfigured sends. P0/High. T1 checkout identity P1/High; D5 alert uniqueness/recovery and T3 POS duplicate messages P1/Medium. Not reproduced incidents; retain one-deduction guard. August explanation accepted: no further investigation/repair.

## Reservation lifecycle

| State | Protection / exit |
|---|---|
| Abandoned before creation | No browsing holds; prepared checkout 15 minutes. Release if locked state proves no provider request attempted. |
| Creation uncertain | Protect beyond expiry; recover/investigate, never blind recreate. |
| Created but abandoned | Hold to deadline; release after verified terminal-unpaid result. |
| Failed/cancelled | Authoritative terminal result releases once; reconcile later success if any. |
| Processing at expiry | Stay protective/checking; no new chargeable attempt. |
| Completed awaiting settlement | Protect until consumption/paid-exception resolution. |
| Temporary/extended outage | Protect/retry/escalate; never timeout-only release. |

Recheck on event/return/expiry, then delays 1/2/5/10/15 minutes, then hourly episodes; respect retry-after. Unknown creation/paid exception visible immediately; warn 15 minutes overdue, prominent escalation at 60 minutes, daily unresolved review. Proposed intervals.

Admin compares Ziina identity/merchant/amount/currency/reference/tender evidence; audits reason/action. Proven unpaid releases, paid allocates/remains exception; uncertainty cannot be falsely resolved. No auto-refund/charge.

One active chargeable attempt per shopper context; tabs/retries reuse, changed baskets cannot multiply unresolved holds. Safe resolution allows intentional new purchase. No IP/email-wide block: shared internet/repeat customers independent. New devices/cookies bypass context deduplication; global abuse protection unproven. Custom limits need separate approval.

## Paid multi-line shortage

No partial automatic deduction. Lock all relevant stock; keep own allocations and protect remaining free units as paid-exception holds, excluding other orders. Adjust one order/variant/location allocation, never double count. Entire order ledger unchanged. Available items stay protected/visible until explicit authorised resolution or full atomic retry. Audited resolution cannot invent payment/stock/fulfilment; no automatic refund.

## POS payment-stage proposal — separate approval

Propose five minutes within 3–5. Proceed to payment checks/holds Shop units before tender, bound to sale/register/staff; no browsing holds/extra routine step, discreet countdown.

Persist tender-start before acceptance; refresh resumes server state. Posting consumes own hold; confirmed no-tender cancellation releases. Possible/processing tender at expiry/interruption stays protected for authorised reconciliation; never repeat external charge. Changed basket revalidates; preserve receipts/duplicates/VAT/discounts/rounding. Without this addition, final checks cannot eliminate paid-before-posting conflict. Phase 3 conditional.

## Checkout/provider identity

Server shopper cookie + Cloud context/generation + basket/customer/shipping/payment fingerprint converge simultaneous first tabs under unique locks. Retry identity survives refresh; later intentional purchase follows safe previous resolution.

Persist request-start/reference before POST. Test one provider creation, lost response/binding and two retrying tabs: no second independent creation. operation_id unproven. Without safe retry/lookup, protect uncertainty; recover documented PAYMENT_INTENT_ID return/authenticated webhook only after authoritative reference/merchant/amount/currency match. Otherwise authorised Ziina-record investigation; unrecoverable capability blocks release.

Persist trusted configuration/documented test request flag, never infer mode from domain/assumed GET test field. Phase 0 verifies response evidence/account/environment binding; forbid crossover.

## Notification responsibility

Each customer/internal task retains identity/status/attempt count/last and next attempt/failure/send-message ID/uncertain acceptance/resend history on order-linked metadata, not an email queue.

Before request: resume unsent. During request: reconcile uncertainty. Accepted/local-save failure: recover same-key accepted send/IDs. SDK 0.20 documents slot lookup; helper must retain IDs. Retention/absence guarantees unproven: no log ≠ unsent; never blindly resend.

Reuse active managed sender/branding/helper, customer + info@tallentirehouse.com independently; contact unchanged. Logs/idempotency/signed bounce/complaint/suppression supported, delivered/opened unavailable. Bounded retries respect retry-after/suppression; authorised audited resend intentional. No exactly-once inbox guarantee/external tests.

## Workflow evidence, recovery and costs

App Workflows SDK 1.5: durable step/sleepUntil/startRun/getRun; Cloud responsibility independent of engine. SDK absent; Phase 0 verifies integration without unrelated Zod upgrade.

Project CLI: workspace 0/20,000 scheduled starts/month, app 0; allowance spans apps. Person/event/app starts excluded; waits/retries/resumptions are operations, not scheduled starts, not free execution. Separate event quota unconfirmed; SDK RunLimitReachedError handled explicitly.

| Catch-up | Starts/30 days | Missed-start/event latency |
|---|---:|---|
| Hourly baseline | 720 | Next hourly slot + offset |
| 15-minute alternative | 2,880 | Next slot/offset |

Both fit; alternative 4× idle starts, not necessarily 4× cost. Event/deadline runs primary; no unnecessary polling/cron. Minimum five minutes; hourly offset ≤5 minutes. Schedules only after publish. Cloud/execution/provider/email costs usage-dependent; no verified per-run price.

SDK limits: step default 2/max10 minutes; 128 MB; result1MiB/input2MiB; recommend <~1,000 operations, not hard cap. Default one attempt; maxAttempts includes first, fixed/exponential retry. Global retry/run-duration cap unknown. Event/approval waits1minute–365days; sleep lifetime SLA unconfirmed. API start/read/cancel/deliver100each/second/project.

Published runs retain original version across deployment; preserve old helpers while open. Preview save cancels runs. Retention SLA unknown. Commit responsibility before start; expired leases/bounded recovery generations reclaim failed/missing runs idempotently. Limits/outages retain evidence/holds, resume after service/budget restoration, never bypass quota.

Evidence: CLI/project allowance; SDK workflows/steps/runs-api/durable-operations docs; email README/types/managed guides. Provider [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhook](https://docs.ziina.com/api-reference/webhook). Unknown capabilities remain Phase 0 gates.

## Compact independent health

Admin read-only health computes last successful recovery, overdue execution, oldest critical task, unresolved payments/reservations and failed notifications from Cloud, without workflow execution. Proposed overdue: hourly 75 minutes; 15-minute 30 minutes. Include failed/unstarted run, expired lease/start error. Platform-recorded workflow failure health adds independent signal. When app/Cloud/admin unavailable, no autonomous alert guarantee; external monitoring needs separate approval.

## Phases and evidence gates

Each phase needs separate permission, scope diff, tests/state evidence, unchanged commercial/media baseline and rollback check. Additive schema/RLS/server-only financial grants. Common rollback: stop new initiation, retain evidence/holds/recovery; never restore unsafe logic/erase evidence/replay deductions.

| Phase | Scope / schema / affected functions | Dependencies; tests/acceptance; rollback |
|---|---|---|
| 0 | Contracts/cost/baseline/design, no schema | Prove retry/auth/expiry/mode/IP/platform gates, review POS; evidence-backed decisions, no implementation rollback. |
| 1 | Owned attempts/binding/evidence/recovery metadata; atomic checkout | 0; tabs/lost-response/write faults, complete order/lines/snapshots/holds before payment; stop initiation. |
| 2 | Settlement/availability/hold lifecycle/exception allocation; website/POS/transfers/corrections | 1; last-unit/own-hold/outage/shortage races, no partial/negative/theft; retain protective recovery. |
| 3 | POS receipts, optional hold/tender metadata | 1–2 + separate POS approval; card race/refresh/cancel/duplicates/no extra routine steps; stop new tender, reconcile active. |
| 4 | Notification metadata/workflows/unique threshold event | 1–2/sender/provider gates; handoff uncertainty/never-start/stopped-run; drain responsibility before pause, retain versions. |
| 5 | Orders/health/actions/audit | 2–4; heartbeat/permissions/safe retries, no false resolutions/POS admin access; UI rollback retains audit. |
| 6 | Full isolated acceptance, no commercial changes | Prior phases; all cases/fingerprints pass; clean exact fixtures, failures block release. |
| 7 | Separately approved configuration/activation/checks | All gates; merchant/sender/webhook/IP/workflow monitored rollout; stop checkout, continue recovery. |

Attention Required: order/time/verified payment/inventory/both email states/reason/action, prominent only unresolved. Admin recheck/retry/location review/reasoned resolution audited; no false financial states/POS personal-data access.

Settlement: separately committed Ziina evidence; locked full ledger/deduction/hold-consumption/follow-up transaction or paid exception. Check writes; resume incomplete, never regress Paid. Two successful payments both recorded, only one deduction/fulfilment; prominent audited extra-payment exception, no auto-refund/charge.

Threshold unchanged: paid non-test website totals incl shipping, UAE year1January00:00UTC+4, latest saved conversion, rounded USD>102,000. Report methodology separately, no tax/rate/period changes.

## Acceptance and release

Retain original races/repeated/out-of-order events, payment/stock/line write faults, both send failures/missing config, response-loss, online/online and online/POS last unit, own hold/expiry/delayed/late payment, POS duplicates, threshold race/admin retries.

Add expiry/extended provider outage, never-start/stopped recovery, checkout/settlement deployments, two tabs/lost intent response, two successes/one order, multi-line shortage, POS card race/refresh, email acceptance/save failure, allowance/execution refusal.

Real concurrent isolated operations where practical, simulations/Ziina test mode; show order/payment/inventory/hold/ledger/task counts/states, messages/permissions and baseline reconciliation. No real charge/refund/PIN change/old-order modification/external email. Separate configuration/publish/activation/post-activation approval. Ziina registration overwrites account URL: never redirect live notifications to development. All gates before real payments.
