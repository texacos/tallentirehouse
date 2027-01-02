# Payment finalisation, inventory consistency and checkout reliability

## Scope and approval

Resolve payment recording/recovery, shared stock safety and reliable acknowledgements before live payments. Planning changes no app, configuration or records. Approval permits implementation, not live activation, webhook registration, external email tests or historical repairs. Pricing, weights, variant identities, CSV, website design and Media Library remain unchanged; sequential uploads and all development holds remain.

## Confirmed findings and priorities

Code/live definitions confirm D1/T2 skip Paid recovery and leave saves unchecked; D3/D4 ignore holds at posting and permit negative online stock; verification lacks amount/currency/account and signature/IP checks; D2 duplicates sends and requires an absent Resend secret. All are P0/High readiness blockers.

T1 lacks checkout identity/unique intent binding (P1/High); D5 lacks period uniqueness/retryable delivery; T3 may misreport completed duplicates (P1/Medium). Corrections follow below.

Three website orders are tests; no negative levels. These are code findings, not reproduced incidents or proof of no past damage. Preserve one-deduction protection. T4: August paid test has applied flag but no movement/current product; surviving ledger starts 2 December, posting migration commit 3 December. Likely predates ledger; cause unproven. Read-only/Low, no repair.

## 1. Provider contract and baseline

Ziina API-v2 docs confirm Unix-millisecond expiry, account/amount/currency, three webhook retries, raw-body SHA-256 HMAC and source-IP restrictions.

Independently verify merchant, expiry/pending semantics and trusted hosted source IP; forwarded headers alone are unsafe. Account endpoint is OAuth-only. Treat uncertainties as release gates.

Response documents client-generated operation_id, create schema omits it: prove test-mode retry support; never blindly repeat uncertain creation. Baseline commercial/inventory/media records; exclude old tests from recovery.

Sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhooks](https://docs.ziina.com/api-reference/webhook). No provider call/registration change during planning.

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

Repeated calls resume incomplete work; Paid never regresses on stale events. Additional payments remain visible without repeated fulfilment/deduction. Ordinary admin edits cannot falsify financial states.

Server deadline = creation + 15 minutes, copied to Ziina without extension. Refuse insufficient validity; new attempts revalidate prices/stock. Show discreet reservation/expiry/basket-return and distinct checking state.

Expiry ends initiation, not authority to release unresolved holds. Reconcile around deadline: completed settles; definitively unpaid/closed releases once; pending/uncertain stays protective with retries/attention. Never cancel solely from local expiry, including abandoned sessions.

Late payment uses own protected allocation or free stock excluding other holds; otherwise paid exception, staff notice and acknowledgement without fulfilment promise. Cover completed-before-expiry/confirmed-later, processing-at-expiry, delayed notifications and cancelled sessions.

## 4. Shared stock and POS

Share physical/damaged/reserved/online-protected/sellable calculation across website, basket, holds, settlement, POS catalogue/counting/validation/posting, transfers/corrections. Fix omitted damaged stock in catalogue and holds in corrections. Never sell using admin physical-only availability.

Preserve Shop-only POS, Shop-then-Studio online and location eligibility. Recognise own hold without double counting; lock committing paths consistently. Transfers cannot move protected units; reject unsafe corrections for exception review. No manual hold override.

POS shows reserved/sellable Shop quantities, useful expiry/checking and Studio availability, never shopper details. Rejection preserves tender/sale ID. External terminal charges cannot be undone: reconciliation guidance, no second-charge prompt/auto-refund. Retrieve authorised existing receipt before stock revalidation; uncertain results stay checking.

## 5. Independent emails, threshold and Attention Required

Reuse active managed sender `notify.tallentirehouse.com`, branding/helper and unchanged contact-form recipient. Separate customer acknowledgement and fixed internal `info@tallentirehouse.com` notice; paid exceptions use non-fulfilment wording.

Independent workflow steps use stable order/event/template/purpose keys; order tracks each channel’s awaiting-request/provider-accepted/failed/suppressed, attempts/errors. Managed delivery/backoff plus bounded exponential failed-handoff retries respecting retry-after. No email queue/dispatcher/suppression infrastructure.

Idempotency/log reconciliation cannot guarantee exactly-once inbox delivery; retention undocumented, ambiguous acceptance stays visible. No delivered/opened tracking or confirmed-delivered claims. Signed bounce/complaint events/logs update warnings without bypassing suppression. Authorised audited resend is a new intentional send.

Unique threshold event per UAE period/rule; detection separate from sending. Preserve paid non-test website totals including shipping, UAE 1 January 00:00 onward, latest saved conversion rates, rounded USD strictly above 102,000. No tax/rate/period changes. Delayed recovery evaluates relevant payment period; document methodology separately.

Compact Orders Attention Required becomes prominent only with exceptions. Show order/time, verified payment, inventory/both email states, reason/action. Include uncertain creation/expiry, paid shortage/incomplete work, missing sender and failed critical tasks.

Admin-only repeatable Ziina recheck, safe inventory retry, notification retry, location review and reasoned manual resolution. Audit actor/time/before-after. Resolution cannot invent payment/stock success or bypass fulfilment safety. POS-only staff gain no payment administration/personal data.

## Technical changes, background work and costs

Additive schema: owned attempts, immutable payment evidence, generic recovery responsibility; order deadline/settlement/exception/channel progress; hold lifecycle/consumption; unique threshold period/rule. Unique identities, foreign keys/indexes, RLS/server-only financial grants. No historical backfill/email infrastructure. Reuse exact variants, ledger, posting/PIN/session safeguards/report maths; protect ordinary edits.

Event-driven App Workflows handle creation/deadline waits/retries with stable keys; commit responsibility before start. Hourly catch-up covers missed provider events/unstarted/incomplete work in bounded indexed batches. No cron. 24 runs/day, 720/month within 20,000 allowance; event starts excluded. Schedules start after publish, within five minutes after hour.

Activity-dependent workflow/provider/email/Cloud costs: no verified per-order estimate. Avoid five-minute idle polling. Verify sender/key in preview/published runtime, merchant, webhook secret/trusted IP and recovery readiness. Active domain does not prove delivery. Ziina registration overwrites account URL: never send live notifications to development.

## Acceptance, implementation order and rollback

Test all requested cases with order/payment/hold/ledger/task evidence: return/webhook races; repeated/out-of-order events; interrupted payment/stock/line saves; customer/internal send failures/missing config; response-loss retry; online/online and POS/online last-unit races; own holds; before-expiry payment confirmed later; processing at expiry; late payment after another sale/hold; duplicate POS; simultaneous threshold crossings; admin retries. Assert counts, no negative stock/double deductions and correct messages/permissions.

Real concurrent isolated database operations where practical, provider simulations and Ziina test mode. External sends disabled: end-to-end email requires separate explicit recipient/destination approval. No real terminal charge/refund, staff PIN change or historical repair. Browser evidence, automated tests/security review; reconcile all commercial/media fingerprints and clean exact fixtures only.

Order: provider/baseline → checkout/payment evidence → settlement/shared stock/expiry → emails/threshold/recovery → dashboard/POS → acceptance. Prioritise recording/recovery, stock safety and email reliability before live payments.

Rollback staged/additive: stop new checkout if defective; retain evidence/commitments/safe recovery; roll back presentation separately. Never restore unsafe stock logic, erase evidence, replay deductions or drop schema. Reconcile attempts before stopping workflows. Separate approval for publishing/live configuration/live payments; all readiness gates must pass.