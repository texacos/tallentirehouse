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

Proposed checks: event/return/expiry, delays1/2/5/10/15min then hourly; respect retry-after. Immediate exceptions, overdue15min warning/60min escalation/daily review.

Admin compares Ziina identity/account/amount/currency/reference/tender; audits reason/action. Proven unpaid releases, paid allocates/exception; uncertainty cannot be falsely resolved. No auto-refund/charge.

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

App Workflows SDK1.5 step/sleepUntil/startRun/getRun; Cloud responsibility independent. SDK absent: Phase0 integration gate, no unrelated Zod upgrade.

Project CLI: workspace 0/20,000 scheduled starts/month, app 0; allowance spans apps. Person/event/app starts excluded; waits/retries/resumptions are operations, not scheduled starts, not free execution. Separate event quota unconfirmed; SDK RunLimitReachedError handled explicitly.

| Catch-up | Starts/30 days | Missed-start/event latency |
|---|---:|---|
| Hourly baseline | 720 | Next hourly slot + offset |
| 15-minute alternative | 2,880 | Next slot/offset |

Both fit; alternative4× idle starts, not4× guaranteed cost. Event/deadline runs primary, no unnecessary polling/cron. Minimum5min/hourly offset≤5min; schedules only after publish. Usage-dependent Cloud/provider/email/execution costs, no verified per-run price.

SDK: step default2/max10min,128MB,result1MiB/input2MiB; recommend <~1,000 operations, not hard cap. Default one attempt, configurable fixed/exponential retries counting first. Global retry/run-duration cap unknown. Event/approval waits1min–365days; sleep SLA unknown. Start/read/cancel/deliver100each/sec/project.

Published runs retain version/old helpers across deployments; preview saves cancel. Retention SLA unknown. Commit responsibility before start; expired leases/bounded generations reclaim missing/failed work. Limits/outages retain holds/evidence, resume after service/budget restoration, never bypass quotas.

Evidence: project CLI/allowance, SDK docs and email README/types/managed guides. Ziina [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhook](https://docs.ziina.com/api-reference/webhook). Unknown capabilities remain Phase 0 gates.

## Independent health

Admin read-only view derives last recovery/overdue heartbeat, oldest critical task, unresolved payments/holds and failed notifications from Cloud, independently of workflow execution. Proposed overdue: hourly75min/15-minute30min; show failed/unstarted run/lease/start error. Platform failure health adds signal. No autonomous alert guarantee when app/Cloud unavailable; external monitoring needs approval.

## Phases and approval evidence

Each phase: separate permission, scope diff, tests/state evidence, unchanged commercial/media baseline, rollback check. Additive schema/RLS/server-only financial grants. Common rollback: stop new initiation, retain evidence/holds/recovery; never restore unsafe logic/erase evidence/replay deductions.

| Phase | Scope/data/affected function | Dependency; tests/acceptance; rollback |
|---|---|---|
| 0 | Provider/platform/cost/baseline/design, no schema | Verify retry/auth/expiry/mode/IP/limits, review POS; documented decisions; no implementation rollback. |
| 1 | Owned attempts/binding/payment evidence/recovery metadata; atomic checkout | 0; tabs/lost response/write faults, complete snapshots/lines/holds before payment; stop initiation. |
| 2 | Settlement/availability/hold lifecycle/exception allocations; website/POS/transfers/corrections | 1; last-unit/own-hold/outage/shortage, no partial/negative/theft; retain protective recovery. |
| 3 | POS receipts/optional hold-tender metadata | 1–2 + POS approval; card/refresh/cancel/duplicates/no extra routine steps; stop new tender, reconcile active. |
| 4 | Notification metadata/workflows/unique threshold event | 1–2/sender gates; acceptance uncertainty/missing run; drain responsibility before pause/retain versions. |
| 5 | Orders/health/actions/audit | 2–4; heartbeat/permissions/safe retries/no false resolution; UI rollback keeps audit. |
| 6 | Full isolated acceptance | Prior phases; all cases/fingerprints pass; clean exact fixtures, block release on failure. |
| 7 | Separately approved configuration/activation/checks | All gates; merchant/sender/webhook/IP/workflow monitored rollout; stop checkout, keep recovery. |

Attention Required: order/time/payment/inventory/both emails/reason/action, prominent only unresolved. Admin audited recheck/retry/location review/resolution; no false states/POS personal-data access.

Settlement: Ziina evidence committed separately; locked full ledger/deduction/hold-consumption/follow-up transaction or paid exception. Check writes/resume incomplete, never regress Paid. Two successes both recorded, one deduction/fulfilment, prominent audited extra-payment exception; no auto-refund/charge.

Threshold unchanged: paid non-test website totals incl shipping, UAE year1January00:00UTC+4, latest saved conversion, rounded USD>102,000. Report methodology separately, no tax/rate/period changes.

## Acceptance and release

Retain original races/repeated/out-of-order events, payment/stock/line write faults, both send failures/missing config, response-loss, online/online and online/POS last unit, own hold/expiry/delayed/late payment, POS duplicates, threshold race/admin retries.

Add expiry/extended provider outage, never-start/stopped recovery, checkout/settlement deployments, two tabs/lost intent response, two successes/one order, multi-line shortage, POS card race/refresh, email acceptance/save failure, allowance/execution refusal.

Concurrent isolated operations where practical, simulations/Ziina test mode; demonstrate order/payment/stock/hold/ledger/task states/counts, messages/permissions/baseline. No real charge/refund/PIN change/old-order edit/external email. Separate config/publish/activation/post-check approval; Ziina registration overwrites URL, never redirect live to development. All gates before real payments.
