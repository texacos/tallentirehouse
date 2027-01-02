# Payment finalisation, inventory consistency and checkout reliability

## Approval and priorities

Planning is read-only. Approval permits implementation, not live payment activation, webhook re-registration, external email tests or historical repairs. Pricing, weights, variant identities, CSV, website design and Media Library remain unchanged; sequential uploads and all development holds stay in force.

Confirmed below means established from current code/live definitions, not reproduced financial incidents.

| Issue | Confirmed finding / correction | Priority |
|---|---|---|
| D1/T2 | Paid orders exit before recovery; stock errors are swallowed; several line/payment/link saves are unchecked. Persist payment evidence separately, check every write, resume outstanding work. | P0 / High |
| D3/D4 | POS posting ignores online holds; online posting ignores other orders’ holds and deliberately creates negative stock on shortage. Correct both locked posting paths. | P0 / High |
| Verification | Ziina reread exists, but amount/currency/account comparison and webhook signature/IP checks do not. Add verified bindings and authenticated intake. | P0 / High |
| D2 / emails | Stale snapshots permit duplicate sends; order sending requires an absent Resend secret. Managed sender is active. Use independent managed sends. | P0 / High readiness blocker |
| T1 | No persistent checkout identity; payment-intent index is not unique. Add owned attempts and safe uncertain-creation handling. | P1 / High |
| D5 | Alert read-then-insert has no period uniqueness; failed sending can suppress the year. Separate detection/delivery. | P1 / Medium |
| T3 | Sale ID protects stock, but duplicate/response-loss paths may report failure. Retrieve the existing receipt before stock revalidation. | P1 / Medium |
| T4 | August paid test has stock-applied flag, no online movement and no matching current product. Earliest surviving ledger/variants: 2 December; posting migration commit: 3 December. Likely predates ledger, not proof of cause. | Read-only / Low |

Three existing website orders are tests; no current negative levels. Limited records do not prove absence of past incidents. Preserve transactional one-deduction protection. Reproduce T1/T2/T3 circumstances with isolated tests; do not describe hypothetical damage as observed.

## Phase 1 — Provider contract and baseline

Current integration uses Ziina API-v2 Payment Intents. Official docs confirm future Unix-millisecond `expiry`, account/amount/currency fields, three webhook retries after non-OK response, raw-body SHA-256 HMAC in `X-Hmac-Signature` and source-IP restrictions.

Gate provider-dependent work on:
- Independently confirmed merchant account bound to saved environment/attempt. The documented account endpoint is OAuth-only; do not assume the existing API key supports it.
- Creation retry verification: response documents client-generated `operation_id`, but create schema omits it. Prove supported test-mode retries before relying on them; never blindly repeat an uncertain create.
- Test-mode expiry precision, enforcement and processing-at-expiry semantics. Clock expiry or redirects alone never prove terminal failure.
- Trustworthy original-IP handling on the hosted platform; forwarded headers alone are insufficient. IP compliance is a live-release gate, not an invented header check.
- Baseline fingerprints/counts of existing orders, inventory, ledger, media and test records; exclude historical tests from new recovery work.

Sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhooks](https://docs.ziina.com/api-reference/webhook). No provider call or registration change occurred during planning.

## Phase 2 — Checkout identity and verified payment recording

Persist checkout attempts in Lovable Cloud, owned through an unguessable shopper token and bound to environment plus canonical basket/customer/shipping/payment fingerprint. Browser retries retain the token; simultaneous submissions lock one attempt and reuse its result. Changed contents require revalidation/new intentional attempt; completed purchases cannot be accidentally reused.

One transaction saves order, exact variant-ID lines, immutable server-recalculated price/weight/total snapshots, attempt and complete 15-minute location holds. Validate line counts and quantities. Any failure rolls back and prevents payment initiation.

Persist creation state and any supported provider retry identity before calling Ziina. Check saving intent/link binding before redirect. Timeout/failed binding becomes “creation uncertain”; reconcile by supported provider identity/retry or authorised investigation, never a second independent chargeable session. Do not alter a created session’s totals/deadline.

Authoritative verification compares saved intent/operation where supported, independently verified merchant, presentment amount in minor units, currency and saved environment. Wallet FX amounts are not USD checkout totals. Retain mismatch evidence as an exception, not shop settlement success.

## Phase 3 — Durable settlement and shared stock safety

```text
Return / authenticated webhook / recovery / administrator recheck
  → authoritative Ziina read
  → committed payment evidence + recovery responsibility
  → locked local settlement
      → full allocation: ledger + deduction + consume holds + follow-up responsibility
      → shortage: paid exception, no depletion or fulfilment promise
  → independent customer acknowledgement / internal notice / threshold evaluation
```

Separate payment truth from inventory, fulfilment and notification states. Commit verified success before stock work. A database outage cannot be atomic with Ziina: return retryable failure, recover from provider identity later and never acknowledge without durable responsibility.

Unique successful evidence per payment identity; deterministic order/product/variant/location locks. Validate every line before any depletion. Ledger, stock-applied flag, effective hold consumption and follow-up responsibility commit together. Shortage commits paid/attention exception without partial allocation, negative stock or borrowing another hold. Infrastructure failure retains paid evidence and retry work. No automatic refunds/extra charges.

Repeated calls read current state and resume only incomplete operations. Paid never regresses on stale events. Additional payments for one order remain separately visible without repeating fulfilment/deduction. Ordinary administrator edits cannot falsify financial states.

### Reservations and expiry

One authoritative server deadline: creation + 15 minutes, copied to Ziina expiry without extension. Refuse payment initiation with insufficient validity; a new attempt revalidates prices/stock. Show discreet reservation/expiry wording and basket return, distinguishing expired from “payment still being checked”.

Deadline ends initiation, not authority to release unresolved commitments. Holds stay stock-protecting after expiry until provider reconciliation: completed settles; definitively unpaid/closed releases once; pending/uncertain retains protection, retries and raises attention. Reconcile around the deadline. Never cancel solely from local expiry, including abandoned sessions.

Late verified payment uses its own protected allocation or fully available stock excluding every other protected hold. If unavailable, retain paid exception, notify authorised staff and acknowledge receipt without promising fulfilment. Cover completion-before-expiry/confirmation-after, delayed webhooks, pending-at-expiry and previously cancelled sessions.

### Shared availability and POS

Share physical, damaged, existing reserved, protected online and sellable quantities across website, basket, holds, settlement, POS catalogue/counting/validation/posting, transfers and corrections. Public catalogue currently omits damaged stock; correction guards omit online holds: align both. Selling checks must not use an administrator’s physical-only view.

Preserve Shop-only POS and Shop-then-Studio online with location eligibility. Recognise own-order holds without double counting. All committing paths lock consistently; transfers cannot move protected units; unsafe corrections are rejected for exception review, not silent hold invalidation. No manual override.

POS shows reserved quantity, sellable Shop quantity, useful expiry/checking state and Studio availability, never shopper details. Final rejection preserves tender entries/sale ID. External bank-terminal charges cannot be undone by the app: show reconciliation guidance, never encourage a second charge/auto-refund. Return an existing authorised receipt before stock revalidation; genuinely uncertain results stay “checking”.

## Phase 4 — Independent app emails, threshold and recovery

Reuse active managed sender `notify.tallentirehouse.com`, existing branding/helper and unchanged contact-form recipient. Separate customer acknowledgement and fixed `info@tallentirehouse.com` internal notice; paid exceptions use non-fulfilment wording.

Independent durable workflow steps use stable order/event/template/purpose keys. Track each channel’s awaiting-request, provider-accepted, failed/suppressed, attempts/error/retry outcome on the order. One failure cannot block another. Managed sending handles delivery/backoff; bounded exponential workflow retries cover failed handoff, respecting retry-after. No custom email queue/dispatcher/suppression infrastructure.

Use managed idempotency/log reconciliation, not exactly-once inbox guarantees. Deduplication retention is undocumented: ambiguous acceptance beyond safe reconciliation stays visible rather than blindly resending. Delivered/opened tracking is unavailable; never display confirmed-delivered. Signed bounce/complaint events and logs may update warnings; never bypass suppression. Manual resend is authorised, audited and a new intentional send.

Unique threshold event per configured UAE period/rule, detection independent of sending. Preserve maths: paid non-test website totals including shipping; 1 January 00:00 UAE time onward; latest saved exchange rates; rounded USD total strictly exceeds 102,000. No tax/rate/period changes. Evaluate the relevant payment period on delayed recovery. Document methodology separately for future review.

Event-driven App Workflows handle checkout creation, deadline waits and retries using stable identities. Commit generic recovery responsibility before starting runs so start failure cannot lose work. One hourly catch-up covers missed provider events/unstarted or incomplete responsibilities, in bounded indexed batches. No new cron jobs.

## Phase 5 — Attention Required and permissions

Compact Orders section becomes prominent only with unresolved exceptions. Show order/time, verified payment, inventory, both email states, reason and recommended action; include uncertain creation/expiry, paid shortage/incomplete processing, missing sender and failed critical tasks.

Admin-only repeatable actions: Ziina recheck, safe inventory retry, notification retry, location review and manual resolution with reason. Audit actor/time/before-after. Resolution cannot invent payment/stock success or bypass fulfilment safety. Preserve roles; POS-only staff see only relevant stock/tender reconciliation, not online payment administration.

## Technical changes, costs and dependencies

Additive migrations only: checkout attempts; immutable verified payment evidence; minimal generic settlement/recovery responsibility; order deadline/settlement/exception/per-channel progress; hold lifecycle/consumption; threshold period/rule uniqueness. Appropriate unique identities, foreign keys, indexes, RLS and restricted server-only financial grants. No historical outcome backfill, email infrastructure or stock-ledger rewrite.

Reuse exact variant identities, append-only ledger, existing stock/posting safeguards, POS PIN/session checks and report maths. Verify safe ordinary order-edit permissions alongside new settlement controls.

Hourly catch-up: 24 runs/day, 720/30-day month, within current 20,000 scheduled allowance; event starts do not consume it. Schedules run only after publishing, within five minutes after the hour. Workflow steps, provider reads, managed sends and Cloud activity add usage-dependent costs; no verified per-order monetary estimate exists. Avoid five-minute idle polling. Confirm sender/key/runtime readiness in preview and published environments; active domain alone does not prove end-to-end delivery.

Required release configuration: verified merchant binding, approved webhook secret and trusted-IP strategy, published recovery workflows and sender readiness. Ziina webhook registration overwrites the account URL; never redirect live notifications to development. Configuration changes require separate release approval.

## Phase 6 — Acceptance, rollback and release gates

Test every requested case with order/payment/hold/ledger/task evidence: return/webhook races; repeated/out-of-order events; interrupted payment/stock/line saves; customer/internal send failures/missing config; response-loss retry; online/online and POS/online last-unit races; own holds; completion-before-expiry confirmed later; processing at expiry; late payment after another sale/hold; duplicate POS; simultaneous threshold crossings; admin retries. Assert counts, no negative stock/double deductions, messages and permissions.

Use real concurrent isolated database operations where practical, provider simulations and Ziina test mode. External sends disabled: plan approval does not approve emails; an end-to-end send needs separate explicit test-recipient/destination approval. No real terminal charge, refund, staff PIN change or historical-order repair. Capture browser evidence, automated tests and security review; reconcile all existing commercial/media fingerprints and clean exact fixtures only.

Implement in phase order: provider/baseline → checkout/payment evidence → locked stock/expiry → emails/threshold/recovery → dashboard/POS → acceptance. Prioritise payment recording, settlement recovery, stock safety and reliable acknowledgements before live payments.

Rollback is additive/staged: stop new checkout initiation if defective; retain payment evidence, commitments and safe recovery. Roll back presentation independently. Do not restore unsafe stock rules, erase evidence, replay deductions or drop schema. Reconcile outstanding attempts before stopping workflows. Separate approval required for publishing/live webhook configuration and ultimately live payments; all provider, inventory and notification readiness gates must pass.
