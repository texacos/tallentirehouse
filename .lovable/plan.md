# Payment and inventory consistency — revised plan

Architecture only approved in principle: no implementation/provider creation/publish/configuration/email/transaction/history changes. Preserve pricing/weights/variants/CSV/design/Media Library, sequential uploads/all holds; POS holds separate.

P0/High: D1/T2/D3/D4/verification/D2; P1: T1 High,D5/T3 Medium. Code findings, not incidents; preserve deduction guard. August accepted: no further investigation/repair.

## Reservation lifecycle

One server 15-minute deadline also sets Ziina expiry; no longer session. New attempts reprice/recheck stock; show reservation/expiry/basket-return/checking messages.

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

No partial deduction. Lock stock; keep own allocations/protect remaining free units, never another order’s. One order/variant/location hold, no double counting; whole ledger unchanged. Protection/attention until authorised resolution or full atomic retry; no false financial states/auto-refund.

## POS holds — separate approval

Propose five minutes within3–5: payment entry checks/holds Shop units before tender, bound to sale/register/staff; no browsing holds/extra routine step, discreet countdown.

Persist tender-start; refresh resumes server state. Posting consumes own hold; confirmed no-tender cancellation releases. Possible/processing tender stays protective past expiry/interruption until authorised reconciliation; never repeat charge. Revalidate changed basket; preserve receipts/duplicates/VAT/discounts/rounding. Without this addition final checks cannot eliminate paid-before-posting conflict; Phase3 conditional.

## Checkout/provider identity

Enable checkout only after shared-cookie bootstrap/cross-tab coordination; Cloud context/fingerprint locks converge submissions. Retry survives refresh; safe resolution allows new purchase.

Persist request-start/reference before POST. Test one provider creation, lost response/binding and two retrying tabs: no second independent creation. operation_id unproven. Without safe retry/lookup, protect uncertainty; recover documented PAYMENT_INTENT_ID return/authenticated webhook only after authoritative reference/merchant/amount/currency match. Otherwise admin Ziina investigation; unresolved capability blocks release.

Persist trusted configuration/documented test request flag, never infer mode from domain/assumed GET test field. Phase 0 verifies response evidence/account/environment binding; forbid crossover.

## Notification responsibility

Each customer/internal task: identity/status/count/last-next attempt/failure/send-message ID/uncertainty/resend history on order-linked metadata, not email queue.

Before request: resume unsent. During request: reconcile uncertainty. Accepted/local-save failure: recover same-key accepted send/IDs. SDK 0.20 documents slot lookup; helper must retain IDs. Retention/absence guarantees unproven: no log ≠ unsent; never blindly resend.

Active managed sender/branding/helper; independent customer/info@tallentirehouse.com notices/contact unchanged. Logs/idempotency/signed bounce/complaint/suppression supported, delivered/opened unavailable. Bounded retries respect suppression/retry-after; audited intentional resend, no exactly-once guarantee/external tests.

## Workflow evidence, recovery and costs

App Workflows SDK1.5 step/sleepUntil/startRun/getRun; Cloud owns responsibility. SDK absent: Phase0 integration gate, no unrelated Zod upgrade.

CLI: workspace0/20,000 scheduled starts/month, app0, allowance shared across apps. Person/event/app starts excluded; waits/retries/resumptions are operations, not scheduled starts/free execution. Separate event quota unknown; handle SDK RunLimitReachedError.

| Catch-up | Starts/30 days | Missed-start/event latency |
|---|---:|---|
| Hourly baseline | 720 | Next hourly slot + offset |
| 15-minute alternative | 2,880 | Next slot/offset |

Both fit; alternative4× idle starts, not4× guaranteed cost. Event/deadline runs primary, no unnecessary polling/cron. Minimum5min/hourly offset≤5min; schedules only after publish. Usage-dependent Cloud/provider/email/execution costs, no verified per-run price.

SDK: step default2/max10min,128MB,result1MiB/input2MiB; recommend <~1,000 operations, not hard cap. Default one attempt, configurable fixed/exponential retries counting first. Total retry/run cap unknown. Event/approval waits1min–365days; sleep SLA unknown. Start/read/cancel/deliver100each/sec/project.

Published runs retain version/helpers; preview saves cancel. Retention SLA unknown. Commit responsibility before start; expired leases/bounded generations reclaim missing/failed work. Limits/outages retain holds/evidence, resume after service/budget restoration, never bypass quotas.

Evidence: project CLI/guides; SDK1.5 workflows.md/steps.md/runs-api.md; email README/types. Ziina [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhook](https://docs.ziina.com/api-reference/webhook). Unknown capabilities remain Phase 0 gates.

## Independent health

Read-only admin view: last recovery/overdue heartbeat, oldest critical task, unresolved payments/holds/failed notices, derived from Cloud without workflow execution. Overdue hourly75min/15-minute30min; show failed/unstarted run/lease/error. Platform failure health adds signal. No autonomous alert guarantee during app/Cloud outage; external monitoring needs approval.

## Phases and approval evidence

Each phase: separate permission, diff/tests/states, commercial/media baseline/rollback evidence. Additive schema/RLS/server-only grants. Rollback: stop initiation, retain evidence/holds/recovery; never restore unsafe logic/erase evidence/repeat deductions.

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

Attention Required: order/time/payment/stock/both notices/reason/action; prominent only unresolved. Audited admin recheck/retry/location/resolution, no false states/POS personal data.

Webhook verifies raw HMAC/source and authoritative identity; acknowledge only durable work/retry responsibility. Database outage returns retryable failure; recovery rereads Ziina. Settlement: evidence committed separately; locked full ledger/deduction/hold-consumption/follow-up transaction or paid exception. Check writes/resume incomplete, never regress Paid. Two successes both recorded, one deduction/fulfilment, prominent audited extra-payment exception; no auto-refund/charge.

Threshold unchanged: paid non-test web totals incl shipping, UAE1Jan00:00UTC+4, latest saved conversions, rounded USD>102,000. Separate methodology report; no tax/rate/period changes.

## Acceptance and release

Retain original races/repeated/out-of-order events, payment/stock/line write faults, both send failures/missing config, response-loss, online/online and online/POS last unit, own hold/expiry/delayed/late payment, POS duplicates, threshold race/admin retries.

Add expiry/extended provider outage, never-start/stopped recovery, checkout/settlement deployments, two tabs/lost intent response, two successes/one order, multi-line shortage, POS card race/refresh, email acceptance/save failure, allowance/execution refusal.

Concurrent isolated tests/simulations/Ziina test mode: order/payment/stock/hold/ledger/task states/counts, messages/permissions/baseline. No real charge/refund/PIN change/old-order edit/email. Separate release/post-check approval; Ziina overwrites webhook URL: never redirect live to development. All gates before live payments.
