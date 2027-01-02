# Payment finalisation and inventory consistency — revised plan

## Approval boundary and confirmed scope

Architecture accepted in principle only. No implementation, publishing, live configuration, payment creation, external emails, transactions or historical changes are approved. Preserve pricing/weights/exact variants, CSV, design, Media Library, sequential uploads and all holds. POS payment-stage reservations are a separately reviewable addition.

Confirmed code defects: D1/T2 skip Paid recovery/unchecked saves; D3/D4 posting ignores holds and allows negative online stock; verification lacks amount/currency/account/signature/IP checks; D2 duplicate/misconfigured sends. P0/High. T1 checkout identity: P1/High. D5 alert uniqueness/retry and T3 duplicate POS message: P1/Medium. Existing one-deduction guard remains. These are code findings, not reproduced incidents. August explanation accepted; no further historical investigation/repair.

## Answers and required policies

### Reservation lifecycle

Proposed states below govern availability, not just expiry timestamps.

| State | Stock protection and exit |
|---|---|
| Abandoned before payment creation | No browsing hold. Prepared checkout protects for 15 minutes; release only when the locked creation state proves no provider request was attempted. |
| Creation outcome uncertain | Protect allocated units beyond deadline; recover known identity/callback or investigate. No blind new payment session. |
| Created session abandoned | Protect until deadline, then reconcile Ziina; release only on proven terminal unpaid outcome, not local clock. |
| Definitively failed/cancelled | Authoritative verified terminal result releases once under lock; retain history and handle any later verified success as exception/reconciliation. |
| Processing at expiry | Continue protective hold; show checking, prevent another chargeable attempt. |
| Completed, local settlement pending | Protect until atomic consumption or paid-exception resolution. |
| Temporary Ziina outage | Keep protection and pending reconciliation, visible reason/age. |
| Extended outage | Continue protection with escalated administrator investigation; no maximum-duration automatic release. |

Recheck immediately on event/return, at expiry, then after 1, 2, 5, 10 and 15 minutes; thereafter hourly recovery episodes. Respect provider retry-after. Show attention immediately for unknown creation/paid exceptions, warning at 15 minutes overdue and prominent escalation at 60 minutes; daily unresolved review, not automatic release. These are proposed operational intervals, not provider guarantees.

Investigation: authorised admin rechecks Ziina, compares saved identity/merchant/amount/currency/reference and tender evidence, records reason/action. Confirmed unpaid can release; paid can allocate or remain exception. Uncertain cannot be “resolved” by inventing payment or stock. No automatic refunds/extra charges.

Prevent avoidable abandoned commitments through one active chargeable attempt per shopper checkout context, reused across tabs/retries. Changed basket cannot silently multiply holds while an earlier payment is unresolved. After resolved completion/cancellation, an explicit new purchase gets a new attempt. No email/IP-wide blocking: repeat customers and shared internet users are independent. Cookie deletion/new devices can bypass context deduplication; global malicious inventory exhaustion is not guaranteed prevented. Custom anti-abuse limits require separate approval; do not add ad-hoc IP throttling.

### Paid multi-line shortage

No partial automatic deduction. Under the same locks, retain the order’s existing allocations and protect remaining currently free units as paid-exception holds; never reserve another order’s units. One allocation per order/variant/location, adjusted rather than added twice. Ledger stays unchanged for the entire order. Available items remain protected, with visible age/escalation, until authorised resolution. Retry full allocation atomically; explicit audited resolution may release/change commitments without falsely marking fulfilment, payment or stock success. No automatic refund.

### Separately reviewable POS payment-stage reservation

Propose five minutes initially, within requested 3–5 range. Proceed to payment checks/holds Shop units server-side before card/cash tender; ordinary browsing has no hold. Bind hold to existing sale ID/register/staff authority. Payment screen appears normally with discreet countdown: no routine extra assistant step.

Persist payment-stage/tender-start state before instructing acceptance. Refresh resumes server-held sale/tender state, not a new sale. Successful posting consumes its own hold; confirmed no-tender cancellation releases. Expired/ interrupted tender-possible or card-processing state stays protective until authorised reconciliation, never a second external charge. If no tender was begun and cancellation is certain, safe release. Validate changed baskets against the same identity.

Preserve receipt retrieval/duplicate protection, Shop-only selling, VAT/discounts/rounding and external-terminal independence. Without this separately approved addition, final checks improve inventory but cannot eliminate the customer-paid-before-posting conflict. Phase 3 remains conditional.

### Checkout identity and lost creation response

Use a server-issued shopper cookie plus Cloud checkout-context identity; unique locked context/generation and canonical basket/customer/shipping/payment fingerprint make simultaneous first submissions across tabs converge. Stable server-owned attempt survives refresh/retry; cross-tab notices are convenience, not authority. Genuinely new purchase uses explicit new generation after previous outcome is safe.

Ziina response documents operation_id but create schema omits it: unsupported behaviour is not assumed. Save attempt/request-start/reference before POST. Test lost response with provider creating once, local binding failing, two tabs retrying: no second independent creation.

Fallback if safe create retry/lookup is unavailable: retain uncertain state, protect stock, recover through documented PAYMENT_INTENT_ID return placeholder or authenticated webhook only when authoritative fields match the stored unique attempt reference and merchant/amount/currency. Otherwise authorised investigation of Ziina records is required. Do not auto-create another session; unresolved capability can block live release.

Bind test/live locally at creation using trusted configuration and documented test request flag, storing account/environment and expected amounts. Do not infer mode from domain or assume GET returns a test flag. Verify actual supported response/callback evidence in Phase 0; reject mismatched bindings and forbid test/live crossover.

### Email responsibility

No custom email queue does not mean no local responsibility. Each customer/internal logical task retains stable identity, status, attempts, last/next attempt, failure reason, supported send/message ID, uncertain acceptance and manual resend history as order-linked settlement metadata.

Before-request interruption: resume unsent task. During-request interruption: mark uncertain; reconcile managed identity/log evidence before retry. After acceptance/local-save failure: retrieve accepted send by stable key and save IDs/status, not another logical send. SDK 0.20.0 documents same-key accepted-send recovery at upload-slot lookup; helper currently discards returned IDs and must preserve them. Retention/absence guarantees remain Phase 0 checks: a missing log alone is not proof of no send. Ambiguity stays visible, never blindly resent.

Managed domain is active. Reuse branding/helper with independent customer and info@tallentirehouse.com notices; preserve contact recipient. Managed logs/idempotency, signed bounce/complaint events and suppression are supported. Delivered/opened tracking is not; show provider-accepted, not confirmed-delivered. Bounded retries respect retry-after/suppression. Manual resend is authorised/audited and intentional. No external email tests approved.

### Platform evidence, reliability and cost

Use App Workflows SDK 1.5.0: durable ctx.step, sleepUntil, stable startRun keys and getRun; Cloud holds business responsibility, engine holds execution progress. SDK is not currently installed; Phase 0 verifies integration without upgrading unrelated Zod usage.

Project evidence: workflows list reports 0 of 20,000 scheduled runs/month, this app 0; platform allowance is workspace-wide across apps. Person/event/app starts do not consume scheduled allowance. Waits/retries/resumptions are steps, not new scheduled starts; this does not make their execution free. No separate effective event quota was confirmed. SDK exposes RunLimitReachedError: handle refused starts/usage pauses explicitly rather than assuming unlimited operation.

| Catch-up | Starts/30 days | Recovery after missed event/start |
|---|---:|---|
| Hourly, proposed baseline | 720 | Up to next hourly slot plus allowed start offset |
| Every 15 minutes, alternative | 2,880 | Up to next 15-minute slot/offset |

Both fit current allowance; 15-minute has four times idle starts, not necessarily four times total cost. Event/deadline runs remain primary, not polling every record. Hourly may leave missed work visible longer; separately choose faster cadence after measured need. Current minimum schedule: five minutes. Hourly start offset up to five minutes; schedules run only after publish. No unnecessary polling/cron.

SDK evidence: step timeout 2 minutes default/10 maximum; 128 MB isolate; 1 MiB result, 2 MiB input; recommend under about 1,000 operations, not a documented hard total limit. Default one attempt; configurable maxAttempts includes first attempt, exponential/fixed backoff; documented global retry/run-lifetime cap unknown. Event/approval waits allow 1 minute–365 days; no equivalent sleep lifetime guarantee inferred. API start/read/cancel/deliver limit: 100 each/second/project.

Published runs stay on original version across deployment; preserve previous versions/helpers while open. Preview save cancels runs. No documented unfinished-run retention SLA established. Responsibilities survive independently and are reclaimed by expired execution leases, bounded recovery generations and audited admin retries; stable IDs prevent duplicate effects.

Usage-dependent Cloud/execution/provider/email charges have no verified per-run monetary estimate. Budget/credit pauses, limit refusal, timeout or stopped engine must leave responsibilities/holds intact and health overdue; recover after service/budget restoration, not bypass limits. More frequent idle checks can keep Cloud active.

Evidence: project scheduled-run guidance and workflows list; SDK docs workflows.md, steps.md, runs-api.md, durable-operations.md; email SDK README/types and managed-email guides. Unconfirmed retention/cost/cap guarantees are Phase 0 gates, not promises.

### Independent background health

Compact admin read-only health computes last successful recovery, overdue heartbeat, oldest critical task, unresolved payments/reservations and failed notifications from Cloud, without requiring recovery execution. Proposed overdue threshold: hourly 75 minutes; 15-minute 30 minutes. Show unstarted/failed run, lease expiry and start error. Platform-recorded workflow failure health is another independent signal. If admin/app/Cloud are unavailable, no guaranteed autonomous alert is claimed; external independent monitoring would need separate approval. Recheck/retry actions use the same guarded operations.

## Phased implementation and approval gates

Every phase delivers scope diff, tests/state evidence, unchanged commercial/media baseline and rollback check before separate permission to proceed. Additive migrations only; RLS/restricted server financial grants; no historical repair. Stop new initiation on failure, retain evidence/holds/recovery, never restore unsafe stock logic, erase evidence or replay deductions.

| Phase | Scope, affected functions and data | Dependencies / acceptance / rollback evidence |
|---|---|---|
| 0 | Provider/platform contracts, costs, baseline and decisions; no schema | Resolve retry/auth/expiry/environment limits and POS choice. Evidence-backed design; no implementation rollback needed. |
| 1 | Owned checkout attempts, unique payment binding/evidence and recovery metadata; order creation/verification | Phase 0; atomic order/variant lines/recalculated snapshots/holds, checked writes. Fault/two-tab/lost-response tests. Stop new initiation; retain evidence. |
| 2 | Settlement, shared availability, hold lifecycle/deadline/exception allocations; website/POS posting/transfers/corrections | Phase 1; consistent locks, one deduction/hold consumption, no negatives/theft/partial depletion. Stock/race/outage tests. Pause initiation, keep protective recovery. |
| 3 | POS integration/receipt recovery; optional five-minute payment holds and persistent tender stage | Phases 1–2 plus separate POS approval. Shop last-unit/card/refresh/cancel tests, no extra routine steps. Disable new tender initiation, reconcile active stages. |
| 4 | Independent notification metadata, durable recovery execution, unique threshold event | Phases 1–2; sender/SDK gates. Interrupted handoff, unknown acceptance, missed/failed run tests. Pause new work only after draining responsibilities; retain run versions. |
| 5 | Orders Attention Required, independent health, authorised actions/audit | Phases 2–4. Payment/inventory/email reasons/actions, no false resolutions/POS access. Permission/stale-heartbeat tests. UI rollback retains responsibility/audit. |
| 6 | Isolated full acceptance, concurrency, deployments and limits; no commercial changes | Prior phases; demonstrate every required state/count and baseline reconciliation. Clean exact fixtures; failures stop release. |
| 7 | Separately approved production configuration/activation and post-activation checks | All gates; merchant/sender/webhook/IP/workflow readiness and monitored rollout. Ziina registration overwrites account URL: never point it at development. Stop new checkout on fault, continue safe reconciliation. |

Settlement: authoritative Ziina reread, separately committed payment evidence; locked full allocation/ledger/stock-applied/hold consumption/follow-up responsibility transaction, or explicit paid exception. Repeated/out-of-order events resume incomplete work, never regress Paid. Two distinct successful payments must both persist; only one deduction/fulfilment, prominent audited extra-payment exception, no automatic refund/charge.

Threshold remains paid non-test website totals including shipping, UAE calendar year starting 1 January 00:00 UTC+4, latest saved conversion rates, rounded USD total strictly above 102,000. No calculation changes; separately report methodology for future review.

Acceptance retains all original cases and adds outages at expiry/extended outage, never-start/stopped workflow, deployments during checkout/settlement, two tabs/lost intent response, two successes/one order, multi-line shortage, POS card race/refresh, accepted-email/save failure and allowance/execution refusal. Real concurrent isolated operations where practical, provider simulations/Ziina test mode; show order/payment/inventory/hold/ledger/task states, permissions/messages and baseline reconciliation. No real charge/refund, staff PIN change, old-order modification or external email. Production tests/configuration/activation require separate approval.
