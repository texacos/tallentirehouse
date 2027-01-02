# Supplementary payment assessment after Ziina's written reply

Read-only. Nothing was changed, no payment started, the webhook registration and secret were not touched. Earlier findings (D1–D5, T1–T4) are kept and re-rated below. "Confirmed" means read in the current code, live database or Ziina's reply; "Assumption" is marked as such.

## A. Updated findings

| Ref | Earlier finding | Now |
|---|---|---|
| D1 | Duplicate confirmation emails (return page and webhook both settle) | Confirmed, unchanged. High. |
| D2 | Paid order can stop before stock, email, threshold work | Confirmed, unchanged. High. |
| D3 | Till posting ignores online holds | Confirmed, unchanged. High. |
| D4 | Payment accepted after the 15-minute hold ends | Confirmed and now certain to be possible: Ziina states a card payment handed off before expiry can complete afterwards. Critical. |
| D5 | Threshold alert not unique per year | Confirmed, unchanged. Medium. |
| T1 | Duplicate pending orders | Upgraded to confirmed: Ziina has no idempotency, and each click creates a new order, new hold and new payment. High. |
| T4 | August test order deducted stock | Upgraded to confirmed design defect: stock deduction does not check the test flag, so any paid test order reduces real stock. High. |
| N1 | New | No expiry is sent to Ziina. A payment link stays payable long after the 15-minute hold has gone. Critical. |
| N2 | New | One payment reference per order, overwritten, not unique. No attempt history. High. |
| N3 | New | Payment is accepted on status alone; amount, currency and test/live are not compared. Medium. |
| N4 | New | Webhook accepts any sender; no signature or address check, and no webhook secret is stored in the project. Low impact today (status is always re-read from Ziina, unknown IDs are ignored) but unknown IDs are silently dropped. Medium. |
| N5 | New | Holds end by clock only. Nothing asks Ziina before stock is released and nothing runs in the background; Ziina sends no cancellation notice. High. |
| N6 | New | The payment link is returned to the browser without checking that saving the payment reference succeeded. Medium. |
| N7 | New | A paid order with a shortage is forced through with negative stock instead of an exception. High. |

## B. Safeguards that remain sufficient

- Payment status is always re-read from Ziina; webhook content is never trusted.
- Stock deduction is claimed once per order; checkout locks products and stock and respects other holds.
- Prices, shipping and totals are recalculated on the server; test mode defaults to on; reports and the UAE threshold already exclude test orders.
- Till sale identity, tenders, VAT and refunds are untouched by this work.

## C/D. Risks ranked

| Rank | Risk | Severity | Likelihood |
|---|---|---|---|
| 1 | Late payment after hold ended, item sold elsewhere (D4, N1, N5) | Critical | Medium, rises with volume |
| 2 | Till sells online-reserved stock (D3) | High | Medium |
| 3 | Two payments for one purchase (T1, N2) | High | Medium (double click, refresh, timeout) |
| 4 | Paid order left unfinished or forced negative (D2, N7) | High | Low–medium |
| 5 | Test payment reduces real stock (T4) | High | Low while live is off; certain per paid test |
| 6 | Duplicate customer emails (D1) | Medium | High once email sending works |
| 7 | Wrong amount or test/live accepted (N3) | Medium | Low |
| 8 | Unverified webhook sender, unknown IDs dropped (N4) | Medium | Low |
| 9 | Threshold alert duplicates or suppression (D5) | Medium | Low |

## E. Recommended database changes (additive only)

- `checkout_attempts`: one row per browser checkout key (server-issued, unique), basket fingerprint, linked order. Repeat clicks, refreshes and concurrent requests resolve to the same order.
- `payment_attempts` (dedicated table, recommended over extending `orders`): order, Ziina intent ID (unique, nullable until known), immutable server-set `is_test`, amount in minor units, currency, expiry sent, state (creating, creation_uncertain, open, completed, canceled, failed, superseded, late_completed), created/verified times, last Ziina status, check count, next check time. Never updated in place for a new attempt; the existing order column stays as "current attempt" only.
- `payment_events`: every webhook and verification result, including unknown intent IDs, with source address and signature result.
- `stock_holds`: add `protect_until` and `release_state` (active, awaiting_verification, released, converted, exception). Availability counts a hold until it is explicitly released, not until a clock time.
- `order_exceptions`: paid-but-unfulfillable, duplicate payment, unknown payment, uncertain creation; with status, notes and audit trail.
- One shared availability function used by website, checkout, till catalogue, till basket check and till posting (closes D3).
- Test orders: hold and deduct nothing from real stock.

## F. Recommended backend changes

1. Creation: find or create the order by checkout key; reuse an attempt that is open, unexpired and matches amount; otherwise supersede and create one new attempt. Record the attempt as "creating" first, send Ziina a 15-minute expiry, save the returned ID, confirm the save, only then return the link.
2. Lost reply from Ziina: mark attempt creation_uncertain, keep stock protected, create one replacement with the remaining window only (never a fresh 15 minutes beyond the order's protection), show the customer the new link. The orphan cannot be looked up (Ziina confirms `message` is not searchable), so it is protected by its short expiry and the 45-minute window.
3. Lost reply to the browser: the same checkout key returns the already saved link; no new intent.
4. One finalisation routine for return page, webhook and background check: lock the order, GET the intent, compare ID, status, amount, currency, order link and stored `is_test`, record evidence, then either allocate all lines atomically or raise an exception with no partial deduction. Repeat calls find the work done.
5. Second completed payment for a paid order: recorded as received, flagged duplicate payment, no stock or revenue effect, administrator review. No automatic refund.
6. Late payment after release: recorded as received; allocate if still fully available, otherwise exception protecting whatever remains.
7. Webhook: verify HMAC SHA-256 on the raw body once the existing secret is known; log and retain unknown IDs; always answer quickly and let the shared routine do the work.
8. Emails and threshold alert become separate retryable tasks keyed per order or per financial year (D1, D5).

## G. Frontend changes

- Pay button disabled while working, carries the checkout key; refresh resumes the same payment.
- Visible 15-minute countdown; after it, "we are confirming your payment" instead of "failed" until Ziina is checked.
- Return page polls the shared status; clear message for received-but-under-review.

## H. Scheduled processes

One background check every 15 minutes (about 2,880 starts a month of the 20,000 workspace allowance), plus a per-attempt follow-up started at checkout:

- At expiry +0, +5, +15, +30 minutes: GET the intent. Completed → finalise. Canceled or failed at or after +30 → release. Unknown or unreachable → keep protected.
- Then hourly, up to 24 checks; warning at 15 minutes overdue, escalation at 60 minutes, daily review item thereafter. No timeout-only release.
- Also sweeps: attempts stuck in creating, paid orders with unfinished stock or emails, stale holds, open exceptions, and its own health (last successful run).

## I. Administrative changes

- Orders: "Payment attempts" panel per order (every Ziina ID, test/live, state, times).
- "Attention required" list: exceptions, uncertain payments with age, overdue checks, recovery health. Actions: re-check with Ziina, release after confirmed cancellation, mark reviewed with note. No action can mark an order paid or deduct stock by hand.
- Till: no new screens; it simply stops offering reserved stock.

## J. Phases (each needs separate approval)

| Phase | Content | Depends on |
|---|---|---|
| 1 | Attempt history, checkout key, expiry sent, save-before-link, verification checks, test isolation | — |
| 2 | Protected holds (15 + 30), shared availability incl. till, atomic allocation, exceptions | 1 |
| 3 | Shared finalisation, duplicate and late payment handling, webhook evidence and signature | 1, 2 |
| 4 | Background reconciliation and health | 1–3 |
| 5 | Independent emails and threshold alert | 3 |
| 6 | Attention required and attempts panel | 2–4 |
| 7 | Controlled Ziina test-mode checks, then live activation decision | all |

## K. Test matrix (isolated fixtures, Ziina test mode only when approved)

| Scenario | Expected |
|---|---|
| Double click, refresh, two tabs | One order, one open attempt, same link |
| Ziina create times out | Uncertain attempt kept, one replacement, stock protected, expiry not extended |
| Reply lost to browser | Same link returned |
| Reference save fails | Link not shown |
| Expires unpaid | Protected to +30, GET shows canceled, released |
| Ziina unreachable at +30 | Stays protected, warning then escalation |
| Completes at minute 16–44 | Finalised normally |
| Completes after release, stock free | Finalised |
| Completes after item sold | Payment recorded, exception, no negative stock |
| Two intents complete | One fulfilment, duplicate flagged |
| Webhook + return + background together | One deduction, one email |
| Repeated, out-of-order webhook | No change after first |
| Unknown intent ID | Logged, not assumed live |
| Wrong amount, currency or test flag | Not finalised, exception |
| Test payment | No stock, report, threshold or production email effect |
| Till sale against reserved unit | Refused |
| Multi-line shortage | No partial deduction |
| Bad signature or foreign address | Recorded, not acted on |

## L. Still unverified / questions for Ziina

- Exact format, unit and minimum of the expiry value; whether GET returns it.
- Whether `canceled` or `failed` can ever later become `completed`, and the longest observed delay.
- Signature header name and whether the current registration has a secret (none is stored in this project; it cannot be inspected without replacing it — a decision for you).
- Whether GET returns any account identifier; whether the address list can change.
- Hosting: the visitor address header is supplied by the hosting edge, but I cannot prove from here that no other path reaches the webhook, so signature should be primary and the address list a secondary, logged check. Assumption until tested.
- Historical records: all three orders are test orders; classify as test, no repair.
