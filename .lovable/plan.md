# Payment finalisation, inventory consistency and checkout reliability

## Approval boundary

Resolve payment recording/recovery and shared stock safety before live customer payments. Planning is read-only; approval permits implementation, not live payment activation, webhook re-registration, external email tests or historical repairs. Product pricing/weights/identities, CSV, website design and Media Library remain unchanged. Sequential uploads and all Media Library holds remain in force.

## Confirmed findings and priorities

Confirmed below means established from current code/live function definitions, not reproduced financial incidents.

| Issue | Evidence and correction | Priority |
|---|---|---|
| D1/T2: paid but incomplete | `settleOrder` stops at Paid; stock errors are logged, not propagated. Several line/payment/link saves are unchecked. Persist verified payment separately; check every write and resume unfinished settlement. | P0 / High |
| D3/D4: stock commitments conflict | POS final posting ignores online holds; online deduction ignores other orders’ holds and deliberately creates negative stock on shortage. Correct both locked posting paths, not only expiry. | P0 / High |
| Payment verification/authentication | Authoritative Ziina reread exists, but amount/currency/account comparison and webhook signature/IP verification do not. Add verified bindings and authenticated intake. | P0 / High |
| D2 / confirmation connection | Stale snapshots can duplicate sends. Order sending requires an absent Resend secret; managed sender is active. Use independent managed customer/internal sends. | P0 / High readiness blocker |
| T1: repeated checkout | No persistent server attempt identity or unique payment-intent index. Use owned attempts, atomic preparation and safe creation recovery. | P1 / High |
| D5: threshold alert | Read-then-insert has no period uniqueness; failed sending can suppress the year. Separate unique detection from delivery. | P1 / Medium |
| T3: duplicate POS result | Unique sale ID protects posting, but simultaneous duplicates/response loss can show failure. Retrieve the original result under the existing till authority. | P1 / Medium |
| T4: historical test | August paid test has `stock_applied=true`, no online movement and no matching current product. Earliest surviving variants/ledger are 2 December; stock-posting migration was committed 3 December. Likely predates this ledger, not proof of its historical cause. | Read-only / Low |

Three existing website orders are tests; no current negative stock. These limited records do not establish absence of past incidents. Repeat stock deduction is already transactionally guarded; preserve it. T1/T2/T3 failure circumstances need isolated reproduction, not claims of observed damage.

## 1. Provider contract and baseline gate

Reuse Ziina’s current API-v2 Payment Intent service, private server key and authoritative GET. Current official specifications confirm `expiry` as a future Unix-millisecond string, `account_id`, amount/currency, and completed/processing states. Webhooks document three retries after a non-OK response, raw-body SHA-256 HMAC in `X-Hmac-Signature`, and source-IP restrictions.

Before implementing provider-dependent logic:
- Confirm merchant account identity independently with the administrator and bind it to saved attempts/environment. Do not assume the OAuth-only account endpoint works with the existing API key.
- Resolve documentation inconsistency: response describes client-generated `operation_id` reuse, but the create request schema omits it. Prove supported creation retries in test mode before relying on it; no blind repeated POST after an uncertain outcome.
- Verify expiry precision/enforcement and pending-at-expiry semantics in test mode. Do not infer terminal failure solely from a clock or redirect.
- Establish a trusted original-IP source on the hosted platform; spoofable forwarded headers are insufficient. Official IP compliance is a live-release gate, not an invented header rule.
- Record fingerprints/counts of existing commercial, inventory, media and test-order records. Do not migrate or process old pending/paid test orders automatically.

Sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [get](https://docs.ziina.com/api-reference/payment-intent/get), [webhooks](https://docs.ziina.com/api-reference/webhook). No provider call or registration change occurred during planning.

## 2. Persistent checkout and payment evidence

Create a persistent checkout attempt bound to an unguessable shopper token, environment and canonical basket/customer/shipping/payment fingerprint. The browser retains the retry token; Lovable Cloud owns the attempt and its state. Concurrent retries lock the same attempt and return its saved result. Changed contents require revalidation and a new intentional attempt; completed purchases cannot be accidentally reused.

One database transaction saves the order, exact variant-ID lines, immutable server-calculated prices/weights/totals, attempt binding and 15-minute location holds. Validate line count/quantity totals and reservation completeness. Failures roll back everything and never initiate payment.

Persist creation state and any supported provider retry identity before calling Ziina. Save and check the returned intent/link binding before redirecting. A timeout or failed binding becomes “payment creation uncertain”; recover by supported identity lookup/retry or authorised investigation, never a second independently chargeable session. Do not change an already-created session’s amount or deadline.

Authoritative verification compares saved intent/operation identity where supported, expected independently verified merchant, presentment amount in minor units, currency and environment. Wallet FX settlement amounts are not compared with USD checkout totals. Mismatches retain evidence as an exception, not a successful shop settlement.

## 3. Durable, resumable settlement

```text
Return / authenticated webhook / recovery / administrator recheck
  → authoritative Ziina read
  → durable verified payment evidence + reconciliation responsibility
  → locked local settlement
      → fully allocated: ledger + inventory + consume holds + follow-up responsibility
      → shortage: paid exception, no stock deduction or fulfilment promise
  → independent customer acknowledgement / internal notice / threshold evaluation
```

Separate external payment truth from inventory, fulfilment and notification states. Commit verified success before stock work so allocation failure cannot erase it. A database outage cannot be made atomic with Ziina: return a retryable error, preserve provider recovery identity, and recover from Ziina later; never acknowledge success without durable responsibility.

One unique successful evidence record per provider payment identity. Lock order/attempt and relevant stock in a consistent order; claim settlement once. Fully validate every line before any deduction. Inventory ledger, stock-applied flag, hold consumption and durable follow-up responsibility commit together. On shortage, commit a paid/attention exception without partial depletion, negative stock or borrowing another hold. On infrastructure failure, retain paid evidence and retry responsibility. No automatic refunds or extra charges.

Repeated calls read current state and finish only outstanding operations. Completed payment never regresses on stale events. Unexpected additional payments for one order remain separately visible and do not repeat fulfilment or deduction. Financial fields cannot be manually falsified through ordinary administrator edits.

## 4. Reservation lifecycle and shared availability

Use one server deadline: reservation creation time + 15 minutes, copied to Ziina expiry without extension. Refuse initiation when too little validity remains; obtain fresh prices/stock for a genuinely new attempt. Show discreet reservation/expiry messages and basket return, distinguishing “expired” from “payment still being checked”.

A deadline ends the customer initiation window, not permission to release an unresolved commitment. Holds remain stock-protecting after that deadline until reconciliation establishes a safe outcome. At expiry, the durable per-attempt run rereads Ziina: completed settles; definitively unpaid/closed releases once; pending/uncertain retains protection and raises attention with controlled retries. Never cancel solely from local expiry. Start reconciliation around the deadline and cover processing-in-progress and delayed completion explicitly.

If a late verified payment has lost its original allocation, lock and check free stock excluding every other protected hold. Allocate fully only if safe; otherwise retain paid exception and acknowledge receipt without promising fulfilment. Never steal the next customer’s unit.

Share physical, damaged, existing reserved, online-protected and sellable quantities across website, basket, holds, settlement, POS catalogue/counting, POS validation/posting, transfers and corrections. Current public catalogue omits damaged stock; correction guards omit online holds; both need alignment. Maintain Shop-only POS, Shop-then-Studio online, location eligibility and own-order hold exclusion. Availability for selling must not use an administrator’s physical-only view.

Lock products, variants and location balances deterministically on every committing path. Reconcile hold state under these locks; never count one commitment twice. Transfers cannot move protected units. Stock corrections cannot silently invalidate commitments: reject unsafe reductions and require exception review, without a manual hold override.

POS shows reserved quantity, sellable Shop quantity, useful expiry/checking state and Studio availability without shopper details. Final rejection preserves tender entries and sale ID. External bank-terminal charges cannot be rolled back by the app: show authorised reconciliation guidance, never invite a second charge or auto-refund. Recover completed receipts before revalidation can reject a duplicate because stock is now gone.

## 5. Reliable app emails and threshold evaluation

Reuse the active managed sender `notify.tallentirehouse.com`, existing branding/template helper and approved contact-form recipient unchanged. Add separate customer acknowledgement and fixed internal `info@tallentirehouse.com` templates. Paid exceptions use different wording from fulfilment-ready confirmation.

Independent durable workflow steps use stable order/event/template/recipient-purpose keys. Track each channel separately on the order: awaiting request, provider-accepted, failed/suppressed, attempts, last error and retry outcome. One failure cannot block the other. Managed sending handles delivery/backoff; workflow retries cover failure before successful handoff with bounded exponential backoff and provider retry-after handling. No custom email queue, dispatcher or suppression infrastructure.

Use managed idempotency and logs for reconciliation, not a promise of exactly-once inbox delivery. Retention duration is not documented; ambiguous acceptance beyond safe reconciliation must stay visible rather than blindly resending. Managed delivered/opened tracking is unavailable: never display “confirmed delivered”. Signed bounce/complaint events and logs can update order warnings; never circumvent suppression. Manual resend is authorised, audited and a new intentional logical send.

Use a unique threshold event keyed by configured UAE period and rule, with delivery separate from detection. Preserve calculation: paid non-test website order totals, including shipping, from 1 January 00:00 UAE time to evaluation; USD conversion uses saved latest rates, rounded total must exceed USD102,000. No tax/rate/period changes. Evaluate the relevant payment period on delayed recovery. Report this methodology separately for future review.

## 6. Attention Required and secure administration

Extend Orders compactly; emphasise only unresolved exceptions. Show order/time, verified payment, inventory and both notification states, reason and recommended action. Include uncertain creation, unresolved expiry, missing sending configuration, paid shortage/incomplete processing and failed critical tasks.

Admin-only repeatable actions: Ziina recheck, safe inventory retry, notification retry, location inventory review and reasoned manual resolution. Audit actor/time/reason/before-after. Resolution cannot invent payment/stock success or bypass fulfilment safety. Preserve existing permissions; POS-only staff receive only inventory/tender-reconciliation information.

## Technical changes and background operation

Additive migrations: checkout attempts; immutable verified payment evidence; minimal generic settlement/recovery responsibility records; order settlement/deadline/exception and per-channel progress fields; hold lifecycle/consumption metadata; threshold period/rule uniqueness. Add appropriate unique identities, foreign keys and retry indexes. No historical backfill that changes commercial outcomes; new workflow eligibility excludes old tests.

Protect new records with RLS, restricted grants and server-only financial functions. Keep authorised read access and safe ordinary order edits. Do not create separate email infrastructure. Reuse exact variant identities, append-only inventory ledger, stock posting guard, POS PIN/session checks and report maths.

Use event-driven App Workflows for creation, expiry (`sleepUntil`) and recovery with idempotent run keys. Commit recovery responsibility before starting a run, so start failure is not lost. One hourly catch-up checks missed provider events and unstarted/incomplete responsibility; bounded indexed batches, no full-catalogue scans. This is 24 scheduled runs/day, 720/30-day month, within the current 20,000 allowance; event starts do not consume scheduled allowance. Published schedules start within five minutes after the hour and only after publishing. No new cron jobs.

Costs: additional workflow steps, provider reads, managed sends and Cloud activity depend on actual orders/retries; no verified per-order monetary estimate is available. Hourly catch-up avoids five-minute polling that keeps Cloud active. Confirm sender readiness/key presence in both preview and published runtime before release; active domain alone does not prove an end-to-end send.

## Implementation order, tests and rollback

1. Baseline and provider contract gates; no live registration changes.
2. Atomic checkout/attempt identity and durable payment evidence/recovery.
3. Shared locked inventory, protected expiry lifecycle and paid exceptions.
4. Managed independent emails, unique threshold evaluation and recovery workflows.
5. Attention Required, authorised retries, customer/POS messages and receipt recovery.
6. Automated fault/concurrency tests, browser checks, security review and baseline reconciliation.
7. Separate release approval for publishing, live webhook signature configuration and eventual live payments. Ziina registration overwrites the account URL: never redirect it to a development endpoint.

Cover every requested acceptance case with state evidence: return/webhook races; repeated/out-of-order events; interrupted payment/stock/line saves; customer/internal send failures and missing config; retry after response loss; two online and POS/online last-unit races; own hold; before-expiry payment confirmed later; processing at expiry; late payment after another sale/hold; duplicate POS; simultaneous threshold crossings; administrator retries. Assert order/payment/hold/ledger/task counts, no negative stock, no duplicated deduction, correct messages and permissions.

Use genuinely concurrent isolated database operations where practical, provider simulations and Ziina test mode only. External sends remain disabled; approving this plan does not approve test emails. Any end-to-end email test requires separate explicit recipient/destination approval. No real terminal charge, refund, staff PIN change or existing-order repair. Capture fresh browser evidence and reconcile all existing commercial/media records; clean only exact fixtures.

Rollback is additive and staged: disable new checkout initiation if a defect appears, retain payment evidence/holds and safe recovery, roll back presentation independently. Do not restore unsafe stock logic, delete evidence, replay financial deductions or drop schema. Investigate outstanding attempts before stopping workflows; no automatic historic stock repairs. All live-readiness gates must pass before accepting real customer payments.
