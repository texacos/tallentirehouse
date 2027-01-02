# Payment finalisation, inventory consistency and checkout reliability

## Scope and approval

Resolve payment recording/recovery, shared stock safety and reliable acknowledgements before live customer payments. This plan changes no application, configuration or records. Approval permits implementation, not live activation, webhook re-registration, external email tests or historical repairs. Pricing, weights, variant identities, CSV, website design and Media Library remain unchanged; sequential uploads and all development holds remain.

## Confirmed findings

“Confirmed” means established from current code/live definitions, not reproduced financial incidents.

| Issue | Finding and correction | Priority |
|---|---|---|
| D1/T2 | Paid orders exit before recovery; stock errors are swallowed; line/payment/link saves are unchecked. Persist payment evidence separately; check writes and resume unfinished work. | P0 / High |
| D3/D4 | POS posting ignores online holds; online posting ignores other holds and deliberately creates negative stock on shortage. Correct both locked posting paths. | P0 / High |
| Verification | Ziina reread exists; amount/currency/account comparison and webhook signature/IP checks do not. Add verified bindings/authenticated intake. | P0 / High |
| D2 / emails | Stale snapshots permit duplicates. Required Resend secret is absent; managed sender is active. Use independent managed sends. | P0 / High readiness blocker |
| T1 | No persistent checkout identity; payment-intent index is non-unique. Add owned attempts and uncertain-creation recovery. | P1 / High |
| D5 | Alert read-then-insert has no period uniqueness; failed sending can suppress the year. Separate unique detection/delivery. | P1 / Medium |
| T3 | Sale ID protects posting, but duplicates/response loss can report failure. Retrieve the existing authorised receipt before stock revalidation. | P1 / Medium |
| T4 | August paid test has stock-applied flag, no online movement or matching current product. Earliest surviving ledger/variants: 2 December; posting migration commit: 3 December. Likely predates ledger, not proof of cause. | Read-only / Low |

Three existing website orders are tests; no current negative levels. This does not prove absence of past incidents. Preserve transactional one-deduction protection; reproduce T1/T2/T3 failure circumstances with isolated tests, not claims of observed damage.

## Phase 1 — Provider contract and baseline gates

The integration uses Ziina API-v2 Payment Intents. Official docs confirm future Unix-millisecond `expiry`, account/amount/currency fields, three webhook retries after non-OK response, raw-body SHA-256 HMAC in `X-Hmac-Signature` and source-IP restrictions.

Before provider-dependent implementation:
- Independently confirm merchant identity and bind it to saved attempts/environment. The account endpoint is OAuth-only; do not assume existing API-key compatibility.
- Resolve retry inconsistency: response documents client-generated `operation_id`, but create schema omits it. Prove test-mode creation retry support; no blind repeated POST after uncertain creation.
- Verify expiry enforcement/precision and pending-at-expiry semantics. Clock/redirect alone never proves unpaid terminal status.
- Establish trustworthy hosted original-IP handling. Spoofable forwarded headers are insufficient; IP compliance is a live-release gate.
- Baseline commercial/inventory/media fingerprints and counts. Exclude historical tests from new recovery; no retrospective modifications.

Sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhooks](https://docs.ziina.com/api-reference/webhook). No provider calls or registration changes during planning.

## Phase 2 — Checkout identity and payment evidence

Persist owned checkout attempts in Lovable Cloud, bound to unguessable shopper token, environment and canonical basket/customer/shipping/payment fingerprint. Browser retains retry token; concurrent identical submissions lock/reuse one attempt. Changed contents require revalidation/new intentional attempt; completed purchases cannot be accidentally reused.

One transaction saves order, exact variant-ID lines, immutable server-recalculated price/weight/total snapshots and complete 15-minute location holds. Validate counts/quantities; any failure rolls back and prevents payment initiation.

Persist creation state/supported retry identity before Ziina POST. Check saving intent/link binding before redirect. Timeout/failed binding becomes “creation uncertain”; recover by supported provider identity/retry or authorised investigation, never a second independent chargeable session. Do not alter a created session’s totals/deadline.

Authoritative GET compares saved intent/operation where supported, independently verified merchant, presentment amount in minor units, currency and saved environment. Wallet FX amounts are not USD checkout totals. Retain discrepancies as exceptions, not successful shop settlement.

## Phase 3 — Resumable settlement and stock protection

```text
Return / authenticated webhook / recovery / administrator recheck
 → Ziina reread → committed payment evidence + recovery responsibility
 → locked settlement
    → full allocation: ledger + deduction + consume holds + follow-up responsibility
    → shortage: paid exception, no depletion or fulfilment promise
 → independent customer acknowledgement / internal notice / threshold evaluation
```

Payment truth is separate from inventory/fulfilment/notification states. Commit verified success before stock work. Database outage cannot be atomic with Ziina: return retryable failure and recover by provider identity; never acknowledge without durable responsibility. Webhook validates raw signature/source, accepts only relevant events and known bindings, and records necessary processing/retry responsibility before success response.

Unique success evidence per payment identity; deterministic order/product/variant/location locks. Validate all lines before depletion. Ledger, stock-applied flag, effective hold consumption and follow-up responsibility commit together. Shortage commits paid/attention exception without partial depletion, negative stock or borrowing another hold. Infrastructure failure retains payment evidence/retry work. No automatic refund/extra charge.

Repeated calls read current state and resume only incomplete operations. Paid never regresses on stale events. Additional payments remain visible without repeating fulfilment/deduction. Ordinary administrator edits cannot falsify financial states.

### Expiry

One authoritative server deadline: creation + 15 minutes, copied to Ziina without extension. Refuse initiation with insufficient validity; new attempts revalidate prices/stock. Show discreet reservation/expiry wording and basket return, distinguishing “expired” from “payment still being checked”.

Deadline ends initiation, not permission to release unresolved commitments. Holds remain protective after expiry until reconciliation: completed settles; definitively unpaid/closed releases once; pending/uncertain retains protection, retries and raises attention. Reconcile around the deadline; never cancel solely from local expiry, including abandoned sessions.

Late verified payment uses own protected allocation or free stock excluding every other protected hold. If unavailable, retain paid exception, notify authorised staff and acknowledge payment without promising fulfilment. Cover completion before expiry/confirmation later, processing at expiry, delayed webhooks and previously cancelled sessions.

### Shared stock and POS

Share physical, damaged, existing reserved, protected online and sellable quantities across website, basket, holds, settlement, POS catalogue/counting/validation/posting, transfers and corrections. Current public catalogue omits damaged stock; correction guards omit online holds: align both. Selling checks must not use administrator physical-only availability.

Preserve Shop-only POS, Shop-then-Studio online and location eligibility. Recognise own hold without double counting; lock all committing paths consistently. Transfers cannot move protected units; reject unsafe corrections for exception review, with no manual hold override.

POS shows reserved quantity, sellable Shop quantity, useful expiry/checking state and Studio availability, never shopper details. Final rejection preserves tender entries/sale ID. External bank-terminal charges cannot be undone by the app: show reconciliation guidance, never invite a second charge/auto-refund. Recover existing authorised receipts before stock revalidation; genuinely uncertain results stay “checking”.

## Phase 4 — Independent app emails, threshold and recovery

Reuse active managed sender `notify.tallentirehouse.com`, branding/helper and unchanged contact-form recipient. Separate customer acknowledgement and fixed `info@tallentirehouse.com` internal notice; paid exceptions use non-fulfilment wording.

Independent durable workflow steps use stable order/event/template/purpose keys. Track each channel’s awaiting-request, provider-accepted, failed/suppressed, attempts/error/retry outcome on the order. One failure cannot block another. Managed sending handles delivery/backoff; bounded exponential workflow retries cover failed handoff and respect retry-after. No custom email queue/dispatcher/suppression infrastructure.

Use managed idempotency/log reconciliation, not exactly-once inbox guarantees. Deduplication retention is undocumented: ambiguous acceptance beyond safe reconciliation stays visible, not blindly resent. Delivered/opened tracking is unavailable; never display confirmed-delivered. Signed bounce/complaint events/logs update warnings without bypassing suppression. Manual resend is authorised, audited and a new intentional send.

Unique threshold event per configured UAE period/rule; detection separate from delivery. Preserve calculation: paid non-test website totals including shipping, 1 January 00:00 UAE time onward, latest saved conversion rates, rounded USD total strictly above 102,000. No tax/rate/period changes. Evaluate relevant payment period on delayed recovery; document methodology separately for future review.

## Phase 5 — Attention Required

Compact Orders section becomes prominent only with unresolved exceptions. Show order/time, verified payment, inventory, both email states, reason and recommended action; include uncertain creation/expiry, paid shortage/incomplete processing, missing sender and failed critical tasks.

Admin-only repeatable actions: Ziina recheck, safe inventory retry, notification retry, location review and reasoned manual resolution. Audit actor/time/before-after. Resolution cannot invent payment/stock success or bypass fulfilment safety. Preserve roles; POS-only staff see relevant stock/tender reconciliation, not payment administration.

## Technical changes and operating costs

Additive schema only: owned checkout attempts; immutable verified payment evidence; minimal generic settlement/recovery responsibility; order deadline/settlement/exception/per-channel progress; hold lifecycle/consumption; threshold period/rule uniqueness. Appropriate unique identities, foreign keys/indexes, RLS and restricted server-only financial grants. No historical outcome backfill or email infrastructure.

Reuse exact variant identities, append-only ledger, existing posting safeguards, POS PIN/session checks and report maths. Verify safe ordinary order-edit permissions.

Event-driven App Workflows handle creation, deadline waits and retries with stable keys. Commit recovery responsibility before starting runs. One hourly catch-up covers missed provider events/unstarted or incomplete responsibility in bounded indexed batches; no new cron.

Hourly catch-up: 24 runs/day, 720/30-day month, within current 20,000 scheduled allowance; event starts do not consume it. Schedules start only after publishing, within five minutes after the hour. Workflow/provider/email/Cloud usage adds activity-dependent costs; no verified per-order monetary estimate exists. Avoid five-minute idle polling. Confirm sender/key readiness in preview and published runtime; active domain alone does not prove delivery.

Required release configuration: verified merchant, approved webhook secret/trusted-IP strategy, published recovery workflows and sender readiness. Ziina registration overwrites account URL; never point live notifications at development. Separate configuration approval required.

## Phase 6 — Acceptance and rollback

Test all requested cases with order/payment/hold/ledger/task evidence: return/webhook races; repeated/out-of-order events; interrupted payment/stock/line saves; customer/internal send failures/missing config; response-loss retries; online/online and POS/online last-unit races; own hold; before-expiry payment confirmed later; processing at expiry; late payment after another sale/hold; duplicate POS; simultaneous threshold crossings; admin retries. Assert counts, no negative stock/double deductions, correct messages/permissions.

Use real concurrent isolated database operations where practical, provider simulations and Ziina test mode. External sends disabled: end-to-end emails require separate explicit test-recipient/destination approval. No real terminal charge/refund, staff PIN change or historical repair. Capture browser evidence, automated tests/security review; reconcile all existing commercial/media fingerprints and clean exact fixtures only.

Implement in phase order, prioritising recording/recovery, stock consistency and email reliability. Rollback is additive/staged: stop new checkout initiation if defective; retain payment evidence, commitments and safe recovery. Roll back presentation independently. Never restore unsafe stock logic, erase evidence, replay deductions or drop schema; reconcile outstanding attempts before stopping workflows.

Separate release approval for publishing/live webhook configuration and ultimately live payments. All provider, stock and notification readiness gates must pass.
