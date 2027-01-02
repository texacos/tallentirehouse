# Payment finalisation, inventory consistency and checkout reliability

## Scope and approval

Resolve payment recording/recovery, shared stock safety and reliable acknowledgements before live payments. Planning changes no app, configuration or records. Approval permits implementation, not live activation, webhook registration, external email tests or historical repairs. Pricing, weights, variant identities, CSV, website design and Media Library remain unchanged; sequential uploads and all development holds remain.

## Findings and priority

Confirmed means established from current code/live definitions, not reproduced financial incidents.

| Issue | Finding / correction | Priority |
|---|---|---|
| D1/T2 | Paid exits skip recovery; stock errors swallowed; line/payment/link saves unchecked. Separate durable payment evidence; check writes; resume unfinished work. | P0 High |
| D3/D4 | POS posting ignores online holds; online posting ignores other holds and deliberately creates negative stock on shortage. Correct both locked paths. | P0 High |
| Verification | Ziina reread exists; amount/currency/account comparison and webhook signature/IP checks absent. Add verified bindings/authentication. | P0 High |
| D2/emails | Stale snapshots permit duplicates; Resend secret absent; managed sender active. Independent managed sends. | P0 High |
| T1 | No persistent checkout identity; intent index non-unique. Owned attempts and uncertain-creation recovery. | P1 High |
| D5 | No period uniqueness; failed send suppresses alert. Unique detection, separate delivery. | P1 Medium |
| T3 | Sale ID protects posting, but duplicates/response loss can report failure. Retrieve existing receipt before stock revalidation. | P1 Medium |
| T4 | August paid test has applied flag but no online movement/current product. Ledger/variants start 2 December; posting migration commit 3 December. Likely predates ledger; cause unproven. | Read-only Low |

Three existing website orders are tests; no current negative levels. Limited records do not prove absence of past incidents. Preserve one-deduction protection; reproduce T1/T2/T3 circumstances in isolated tests, not claims of observed damage.

## 1. Provider contract and baseline

Current integration uses Ziina API-v2 Payment Intents. Official docs confirm future Unix-millisecond expiry, account/amount/currency fields, three webhook retries after non-OK response, raw-body SHA-256 HMAC (`X-Hmac-Signature`) and source-IP restrictions.

Before provider-dependent work, independently confirm merchant identity; verify expiry enforcement and pending-at-expiry semantics; establish trusted hosted original-IP handling rather than spoofable forwarded headers. These are live-release gates. Account endpoint is OAuth-only: do not assume existing-key support.

Creation retry documentation is inconsistent: response describes client-generated `operation_id`, create schema omits it. Prove test-mode retry capabilities before relying on them; never blindly repeat uncertain creation. Baseline all commercial/inventory/media records; exclude historical tests from new recovery.

Sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhooks](https://docs.ziina.com/api-reference/webhook). No provider call/registration change during planning.

## 2. Persistent checkout and payment evidence

Persist owned checkout attempts in Lovable Cloud, bound to unguessable shopper token, environment and canonical basket/customer/shipping/payment fingerprint. Browser retries retain token; concurrent identical submissions lock/reuse one attempt. Changed contents require revalidation/new intentional attempt; completed purchases cannot be accidentally reused.

One transaction saves order, exact variant-ID lines, immutable server-recalculated prices/weights/totals and complete 15-minute location holds. Validate counts/quantities; any failure rolls back and prevents payment initiation.

Persist creation state/supported retry identity before Ziina POST. Check saving intent/link before redirect. Timeout/failed binding becomes “creation uncertain”: supported identity reconciliation/retry or authorised investigation, never another independent chargeable session. Do not alter existing session totals/deadline.

Verify authoritative intent/operation where supported, independently confirmed merchant, presentment amount in minor units, currency and saved environment. Wallet FX amount is not USD checkout total. Retain discrepancies as exceptions, not successful shop settlement.

## 3. Resumable settlement and reservations

```text
Return / authenticated webhook / recovery / administrator recheck
 → Ziina reread → committed payment evidence + recovery responsibility
 → locked settlement
    full allocation → ledger/deduction/hold consumption/follow-up responsibility
    shortage → paid exception, no depletion or fulfilment promise
 → independent customer acknowledgement / internal notice / threshold evaluation
```

Separate payment truth from inventory/fulfilment/notification. Commit success evidence before stock work. Database outage cannot be atomic with Ziina: return retryable failure and recover by provider identity. Webhooks verify raw signature/source, relevant events/known bindings and persist processing/retry responsibility before acknowledging.

Unique success per payment identity; deterministic order/product/variant/location locks. Validate all lines before depletion. Ledger, stock-applied flag, hold consumption and follow-up responsibility commit together. Shortage commits paid/attention exception without partial depletion, negative stock or borrowing another hold. Infrastructure failure retains paid evidence/retry work. No automatic refund/extra charge.

Repeated calls resume incomplete work; Paid never regresses on stale events. Additional payments remain visible without repeated fulfilment/deduction. Ordinary admin edits cannot falsify financial states.

One server deadline: creation + 15 minutes, copied to Ziina without extension. Refuse initiation with insufficient validity; new attempts revalidate prices/stock. Discreet reservation/expiry message, basket return and distinct “payment still being checked” state.

Deadline ends initiation, not authority to release unresolved commitments. Holds remain protective after expiry until provider reconciliation: completed settles; definitively unpaid/closed releases once; pending/uncertain retains protection, retries and raises attention. Reconcile around deadline; never cancel solely from local expiry, including abandoned sessions.

Late paid orders use own protected allocation or free stock excluding every other hold; otherwise paid exception, staff notification and acknowledgement without fulfilment promise. Cover completed-before-expiry/confirmed-later, processing-at-expiry, delayed notifications and previously cancelled sessions.

## 4. Shared stock and POS

Share physical, damaged, existing reserved, protected online and sellable quantities across website, basket, holds, settlement, POS catalogue/counting/validation/posting, transfers and corrections. Current catalogue omits damaged stock; correction guards omit online holds: align both. Selling checks must not use admin physical-only availability.

Preserve Shop-only POS, Shop-then-Studio online and location eligibility. Recognise own hold without double counting; lock committing paths consistently. Transfers cannot move protected units; reject unsafe corrections for exception review. No manual hold override.

POS shows reserved quantity, sellable Shop quantity, useful expiry/checking state and Studio availability, never shopper details. Final rejection preserves tender/sale ID. External terminal charges cannot be undone by the app: reconciliation guidance, never second-charge prompts/automatic refunds. Retrieve authorised existing receipts before stock revalidation; uncertain results stay “checking”.

## 5. Independent emails, threshold and Attention Required

Reuse active managed sender `notify.tallentirehouse.com`, branding/helper and unchanged contact-form recipient. Separate customer acknowledgement and fixed internal `info@tallentirehouse.com` notice; paid exceptions use non-fulfilment wording.

Independent durable workflow steps use stable order/event/template/purpose keys. Track each channel’s awaiting-request, provider-accepted, failed/suppressed, attempts/error/retry outcome on order. Failures independent; managed sending handles delivery/backoff, bounded exponential workflow retries cover failed handoff/respect retry-after. No custom email queue/dispatcher/suppression infrastructure.

Use managed idempotency/log reconciliation, not exactly-once inbox guarantees. Retention undocumented: ambiguous acceptance beyond safe reconciliation stays visible, not blindly resent. Delivered/opened tracking unavailable; never display confirmed-delivered. Signed bounce/complaint events/logs update warnings without bypassing suppression. Manual resend authorised/audited as new intentional send.

Unique threshold event per configured UAE period/rule; detection separate from delivery. Preserve paid non-test website totals including shipping, UAE 1 January 00:00 onward, latest saved conversion rates, rounded USD total strictly above 102,000. No tax/rate/period changes. Evaluate relevant payment period on delayed recovery; document methodology separately for future review.

Compact Orders Attention Required becomes prominent only with exceptions. Show order/time, verified payment, inventory/both email states, reason/action. Include uncertain creation/expiry, paid shortage/incomplete work, missing sender and failed critical tasks.

Admin-only repeatable Ziina recheck, safe inventory retry, notification retry, location review and reasoned manual resolution. Audit actor/time/before-after. Resolution cannot invent payment/stock success or bypass fulfilment safety. POS-only staff gain no payment administration/personal data.

## Technical changes, background work and costs

Additive schema: owned attempts; immutable verified payment evidence; minimal generic recovery responsibility; order deadline/settlement/exception/per-channel progress; hold lifecycle/consumption; threshold period/rule uniqueness. Unique identities, foreign keys/indexes, RLS/restricted financial grants. No historical outcome backfill/email infrastructure. Preserve exact variants, append-only ledger, posting safeguards, PIN/session checks, report maths and safe ordinary order edits.

Event-driven App Workflows handle creation, deadline waits/retries with stable keys. Commit responsibility before starting runs. One hourly catch-up covers missed provider events/unstarted/incomplete responsibility in bounded indexed batches; no new cron. 24 runs/day, 720/30-day month within current 20,000 allowance; event starts do not consume it. Schedules start after publishing, within five minutes after hour.

Workflow/provider/email/Cloud usage adds activity-dependent costs; no verified per-order monetary estimate. Avoid five-minute idle polling. Confirm sender/key in preview/published runtime; active domain alone does not prove delivery. Release needs verified merchant, approved webhook secret/trusted-IP strategy, published recovery and sender readiness. Ziina registration overwrites account URL: never point live notifications at development.

## Acceptance, implementation order and rollback

Test all requested cases with order/payment/hold/ledger/task evidence: return/webhook races; repeated/out-of-order events; interrupted payment/stock/line saves; customer/internal send failures/missing config; response-loss retry; online/online and POS/online last-unit races; own holds; before-expiry payment confirmed later; processing at expiry; late payment after another sale/hold; duplicate POS; simultaneous threshold crossings; admin retries. Assert counts, no negative stock/double deductions and correct messages/permissions.

Real concurrent isolated database operations where practical, provider simulations and Ziina test mode. External sends disabled: end-to-end email requires separate explicit recipient/destination approval. No real terminal charge/refund, staff PIN change or historical repair. Browser evidence, automated tests/security review; reconcile all commercial/media fingerprints and clean exact fixtures only.

Order: provider/baseline → checkout/payment evidence → settlement/shared stock/expiry → emails/threshold/recovery → dashboard/POS → acceptance. Prioritise recording/recovery, stock safety and email reliability before live payments.

Rollback additive/staged: stop new checkout initiation if defective; retain evidence, commitments/safe recovery; roll back presentation independently. Never restore unsafe stock rules, erase evidence, replay deductions or drop schema. Reconcile outstanding attempts before stopping workflows. Separate release approval for publishing/live configuration and ultimately live payments; all readiness gates must pass.
