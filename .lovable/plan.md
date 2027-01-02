# Payment finalisation and inventory consistency — revised plan

Architecture accepted only in principle. No implementation, provider creation, publishing/configuration, emails, transactions or historical changes. Preserve pricing/weights/variants/CSV/design/Media Library, sequential uploads/all holds. POS holds separately reviewable.

P0/High: D1/T2 recovery/unchecked saves, D3/D4 hold-blind posting/negative stock, verification gaps, D2 duplicate/misconfigured sends. P1: T1 identity High; D5 alert/T3 POS messages Medium. Code findings, not reproduced incidents. Preserve deduction guard. August explanation accepted, no further investigation/repair.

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

Proposed rechecks: event/return/expiry, then 1/2/5/10/15-minute delays, then hourly; respect retry-after. Immediate unknown/paid-exception attention, 15-minute overdue warning, 60-minute escalation/daily review.

Admin compares Ziina identity/merchant/amount/currency/reference/tender evidence; audits reason/action. Proven unpaid releases, paid allocates/remains exception; uncertainty cannot be falsely resolved. No auto-refund/charge.

One active chargeable attempt/context: tabs/retries reuse; changed baskets cannot multiply unresolved holds. Safe resolution permits new purchase. No IP/email-wide block; shared internet/repeat customers independent. New cookies/devices bypass deduplication; global abuse protection unproven, custom limits need approval.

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

Published runs retain version/old helpers across deployments; preview saves cancel. Retention SLA unknown. Commit responsibility before start; expired leases/bounded generations reclaim missing/failed work. Limits/outages retain holds/evidence, resume after service/budget restoration, never bypass quotas.

Evidence: CLI/project allowance; SDK workflows/steps/runs-api/durable-operations docs; email README/types/managed guides. Provider [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhook](https://docs.ziina.com/api-reference/webhook). Unknown capabilities remain Phase 0 gates.

## Independent health

Admin read-only view derives last recovery/overdue heartbeat, oldest critical task, unresolved payments/holds and failed notifications from Cloud, independently of workflow execution. Proposed overdue: hourly75min/15-minute30min; show failed/unstarted run/lease/start error. Platform failure health adds signal. No autonomous alert guarantee when app/Cloud unavailable; external monitoring needs approval.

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

Attention Required shows order/time/payment/inventory/both emails/reason/action only prominently when unresolved. Admin recheck/retry/location review/resolution audited, no false financial states/POS personal-data access.

Settlement: separately committed Ziina evidence; locked full ledger/deduction/hold-consumption/follow-up transaction or paid exception. Check writes; resume incomplete, never regress Paid. Two successful payments both recorded, only one deduction/fulfilment; prominent audited extra-payment exception, no auto-refund/charge.

Threshold unchanged: paid non-test website totals incl shipping, UAE year1January00:00UTC+4, latest saved conversion, rounded USD>102,000. Report methodology separately, no tax/rate/period changes.

## Acceptance and release

Retain original races/repeated/out-of-order events, payment/stock/line write faults, both send failures/missing config, response-loss, online/online and online/POS last unit, own hold/expiry/delayed/late payment, POS duplicates, threshold race/admin retries.

Add expiry/extended provider outage, never-start/stopped recovery, checkout/settlement deployments, two tabs/lost intent response, two successes/one order, multi-line shortage, POS card race/refresh, email acceptance/save failure, allowance/execution refusal.

Concurrent isolated operations where practical, simulations/Ziina test mode; demonstrate order/payment/stock/hold/ledger/task states/counts, messages/permissions/baseline. No real charge/refund/PIN change/old-order edit/external email. Separate config/publish/activation/post-check approval; Ziina registration overwrites URL, never redirect live to development. All gates before real payments.
