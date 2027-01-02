# Payment finalisation, inventory consistency and checkout reliability

## Scope and approval

Plan only: no app/configuration/record changes. Implementation approval excludes live activation, webhook registration, external email tests and historical repairs. Preserve pricing/weights/variant identities/CSV/design/Media Library, sequential uploads and all holds.

## Confirmed findings and priorities

Confirmed code defects: D1/T2 skip Paid recovery/unchecked saves; D3/D4 ignore holds and permit negative stock; verification lacks amount/currency/account/signature/IP checks; D2 duplicates sends/absent Resend secret. P0/High readiness blockers.

T1 lacks checkout identity/unique intent binding (P1/High); D5 lacks period uniqueness/retryable delivery; T3 may misreport completed duplicates (P1/Medium). Corrections follow below.

Three test orders, no current negative stock: not proof of no past damage. Preserve one-deduction guard. T4 August paid test lacks movement/current product; ledger starts 2 December, posting commit 3 December. Likely predates ledger, cause unproven; read-only/Low.

## 1. Provider contract and baseline

Ziina API-v2 docs confirm Unix-millisecond expiry, account/amount/currency, three webhook retries, raw-body SHA-256 HMAC and source-IP restrictions.

Independently verify merchant, expiry/pending semantics and trusted hosted source IP; forwarded headers alone are unsafe. Account endpoint is OAuth-only. Treat uncertainties as release gates.

Response documents client-generated operation_id, create schema omits it: prove test-mode retry support; never blindly repeat uncertain creation. Baseline commercial/inventory/media records; exclude old tests from recovery.

Official sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhooks](https://docs.ziina.com/api-reference/webhook). No provider call/registration change.

## 2. Persistent checkout and payment evidence

Persist owned Cloud attempts with shopper token, environment and basket/customer/shipping/payment fingerprint. Browser retains retry token; concurrent identical submissions lock/reuse one attempt. Changed contents/new purchases need revalidation and intentional new identity.

Atomically save order, exact variant-ID lines, recalculated price/weight/total snapshots and complete 15-minute location holds. Check every write/count/quantity; failure rolls back and prevents payment.

Persist creation/retry identity before Ziina POST; save intent/link before redirect. Uncertain creation/binding needs supported reconciliation or authorised investigation, never another chargeable session. Existing totals/deadline remain fixed.

Authoritative GET must match intent/operation where supported, independently verified merchant, minor-unit presentment amount, currency/environment. Wallet FX is not USD checkout total. Mismatches retain evidence as exceptions.

## 3. Resumable settlement and reservations

```text
Return / authenticated webhook / recovery / administrator recheck
 → Ziina reread → committed payment evidence + recovery responsibility
 → locked settlement
    full allocation → ledger/deduction/hold consumption/follow-up responsibility
    shortage → paid exception, no depletion or fulfilment promise
 → independent customer acknowledgement / internal notice / threshold evaluation
```

Commit payment evidence before stock work. Database outage cannot be atomic with Ziina: return retryable failure and recover by provider identity. Webhooks authenticate raw signature/source/known relevant bindings; acknowledge only durable processing/retry responsibility.

Unique success per payment identity; deterministic order/product/variant/location locks. Validate all lines before depletion. Ledger, stock-applied, hold consumption and follow-up responsibility commit together. Shortage: paid exception, no partial depletion/negative stock/borrowing holds. Infrastructure failure retains paid evidence/retry work. No automatic refund/extra charge.

Resume incomplete work; Paid never regresses. Additional payments remain visible without repeated fulfilment/deduction. Admin edits cannot falsify financial states.

Server deadline = creation + 15 minutes, copied to Ziina without extension. Refuse insufficient validity; new attempts revalidate prices/stock. Show discreet reservation/expiry/basket-return and distinct checking state.

Expiry ends initiation, not authority to release unresolved holds. Reconcile around deadline: completed settles; definitively unpaid/closed releases once; pending/uncertain stays protective with retries/attention. Never cancel solely from local expiry, including abandoned sessions.

Late payment uses own protected allocation or free stock excluding other holds; otherwise paid exception, staff notice and acknowledgement without fulfilment promise. Cover completed-before-expiry/confirmed-later, processing-at-expiry, delayed notifications and cancelled sessions.

## 4. Shared stock and POS

Share physical/damaged/reserved/online-protected/sellable calculation across website, basket, holds, settlement, POS catalogue/counting/validation/posting, transfers/corrections. Fix omitted damaged stock in catalogue and holds in corrections. Never sell using admin physical-only availability.

Shop-only POS, Shop-then-Studio online; respect eligible locations/own holds without double counting. Consistent locks; no transfers of protected units, unsafe corrections or manual hold override.

POS shows reserved/sellable Shop quantities, useful expiry/checking and Studio availability, never shopper details. Rejection preserves tender/sale ID. External terminal charges cannot be undone: reconciliation guidance, no second-charge prompt/auto-refund. Retrieve authorised existing receipt before stock revalidation; uncertain results stay checking.

## 5. Independent emails, threshold and Attention Required

Reuse active managed notify.tallentirehouse.com sender/branding/helper; leave contact recipient unchanged. Independent customer and info@tallentirehouse.com notices; paid exceptions promise no fulfilment.

Independent workflow steps use stable order/event/template/purpose keys; order tracks each channel’s awaiting-request/provider-accepted/failed/suppressed, attempts/errors. Managed delivery/backoff plus bounded exponential failed-handoff retries respecting retry-after. No email queue/dispatcher/suppression infrastructure.

Idempotency/log reconciliation cannot guarantee exactly-once inbox delivery; retention undocumented, ambiguous acceptance stays visible. No delivered/opened tracking or confirmed-delivered claims. Signed bounce/complaint events/logs update warnings without bypassing suppression. Authorised audited resend is a new intentional send.

Unique threshold event per UAE period/rule; detection separate from sending. Preserve paid non-test website totals including shipping, UAE 1 January 00:00 onward, latest saved conversion rates, rounded USD strictly above 102,000. No tax/rate/period changes. Delayed recovery evaluates relevant payment period; document methodology separately.

Compact Attention Required prominent only with exceptions: order/time/payment/inventory/both email states/reason/action. Include uncertain creation/expiry, paid shortages/incomplete work, missing sender/failed tasks.

Admin-only repeatable payment recheck, safe stock/notification retry, location review and reasoned resolution; audit actor/time/before-after. No invented payment/stock or unsafe fulfilment. No POS-only payment access/personal data.

## Technical changes, background work and costs

Additive schema: owned attempts, immutable payment evidence, generic recovery responsibility; order deadline/settlement/exception/channel progress; hold lifecycle/consumption; unique threshold period/rule. Unique identities, foreign keys/indexes, RLS/server-only financial grants. No historical backfill/email infrastructure. Reuse exact variants, ledger, posting/PIN/session safeguards/report maths; protect ordinary edits.

Event-driven App Workflows handle creation/deadline waits/retries with stable keys; commit responsibility before start. Hourly catch-up covers missed provider events/unstarted/incomplete work in bounded indexed batches. No cron. 24 runs/day, 720/month within 20,000 allowance; event starts excluded. Schedules start after publish, within five minutes after hour.

Activity-dependent workflow/provider/email/Cloud costs: no verified per-order estimate. Avoid five-minute idle polling. Verify sender/key in preview/published runtime, merchant, webhook secret/trusted IP and recovery readiness. Active domain does not prove delivery. Ziina registration overwrites account URL: never send live notifications to development.

## Acceptance, implementation order and rollback

Tests: return/webhook races; repeated/out-of-order events; interrupted payment/stock/line saves; each email failure/missing config; response-loss retry; online/online and POS/online last unit; own hold; before-expiry payment confirmed later; processing at expiry; late payment after competing sale/hold; duplicate POS; simultaneous thresholds; admin retry. Evidence: order/payment/hold/ledger/task counts, no negatives/double deductions, messages/permissions.

Real concurrent isolated operations where practical, provider simulations and Ziina test mode. No external email without separate recipient/destination approval; no real charge/refund/PIN change/historical repair. Browser evidence, tests/security review; reconcile commercial/media fingerprints, clean exact fixtures.

Order: provider/baseline → checkout/evidence → settlement/stock/expiry → emails/threshold/recovery → dashboard/POS → acceptance. Recording/recovery, stock safety and reliable notices precede live payments.

Rollback staged/additive: stop new checkout if defective; retain evidence/commitments/safe recovery; roll back presentation separately. Never restore unsafe stock logic, erase evidence, replay deductions or drop schema. Reconcile attempts before stopping workflows. Separate approval for publishing/live configuration/live payments; all readiness gates must pass.