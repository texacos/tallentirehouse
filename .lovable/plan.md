# Phase 0A — read-only readiness report

2 January2027. Phase0A completed: source/docs/package/workspace/Cloud reads and published configuration GET. No implementation/install/upgrade/payment creation/transaction/webhook/email/publish/repair. Designs/holds retained; preferred15-minute catch-up; August closed.

## 1. Ziina evidence

A docs; B app; C existing evidence; D controlled test; E Ziina clarification; F absent reviewed contract, not proof no undocumented feature.

App: api-v2.ziina.com/api POST payment_intent/GET payment_intent/{id}; OpenAPI1.0.0 is spec metadata.

| Capability | Classification/result |
|---|---|
|Create/retrieve|A/B: current private-key server client.|
|Expiry|A future Unix-ms string, no maximum found; B not sent currently; D enforcement.|
|Unpaid/processing at expiry|D/E: resulting state/terminality/in-flight completion unverified.|
|Statuses|A requires_payment_instrument/requires_user_action/pending/completed/failed/canceled. Failed/canceled irreversibility D/E.|
|Create retry/operation_id request|E: described in response, absent create schema; no documented Idempotency-Key.|
|Merchant reference|A message/URLs accepted and returned; D unique echo/matching; no dedicated uniqueness field.|
|Reference lookup|F not exposed; POST/log writes logs, not search. E alternatives.|
|Return substitution|A PAYMENT_INTENT_ID in success/cancel URLs; D actual recovery.|
|Merchant|A GET account_id; B no expected-account/amount/currency comparison; independently confirm merchant, account endpoint OAuth-only.|
|Test/live|A create test:true charge-free; B local is_test; published GET test:true/configured:true. No GET test field; D/E mode evidence.|
|Webhook auth|A raw-body SHA256 HMAC/X-Hmac-Signature/IP allowlist; B absent checks. Trusted proxy-IP/registration secret unverified.|
|Retries|A three after non-OK; intervals unspecified; D delivery.|
|Bindings|C three populated/distinct, no duplicates; not provider truth.|

Sources: [create](https://docs.ziina.com/api-reference/payment-intent/create), [GET](https://docs.ziina.com/api-reference/payment-intent/get), [guide](https://docs.ziina.com/api-reference/payment-intent), [webhooks](https://docs.ziina.com/api-reference/webhook), [account](https://docs.ziina.com/api-reference/account), [schema](https://docs.ziina.com/api-reference/payment-service-openapi.json).

## 2. Identity/lost response

Unique provider ID must bind to local attempt; identical amount/products/time never suffice. Proposed recovery: saved attempt UUID in message/unique return URL, authoritative GET reference/account/amount/currency matching; echo requires D.

Known ID from webhook/return may recover binding. No ID/event/return/reference lookup means unattended discovery unproven. Keep uncertainty/holds, no second create. Admin obtains candidate ID from Ziina records, GET-checks exact reference/merchant/amount/currency, audits binding; ambiguous match needs clarification, not guessing/refund.

## 3. Workflow compatibility/entitlement

React19.2/Start1.168.60/Router1.170.41/Vite7.3.1+/TS5.8.3+/Zod3.24.2. SDK1.5 peer ranges Vite>=7.3.1<9/TS>=5.4 match; not installed/no workflows. New direct package SDK@1.5.0, later Vite plugin. Transitives gateway/standard-schema/workflow-core/jose. No shared Zod upgrade: optional SDK schemas, retain Zod validation in server/steps; Zod3 direct JSON-schema conversion unsupported. Manifest integration untested.

Pro active; workspace20,000 scheduled starts/month, app/others0. Event/person/app starts excluded. Hourly720 vs preferred15-minute2,880, leaves17,120. Minimum5min/hourly offset≤5min; schedules production-only. Events/deadlines primary, catch-up only missed work.

SDK: durable step/sleepUntil/startRun/getRun; step default2/max10min,128MB,1MiB result/2MiB input; recommend <~1,000 operations, not cap. Retry default one/configurable counting first; APIs100each/sec/project. Published runs preserve original versions/helpers; preview saves cancel. Total run/retry/retention SLA and sleep/resume unit counts unknown. Persist responsibility before start; leases/guarded recovery reclaim interrupted work after deployment/limits, never release stock on engine/budget failure.

Evidence: source/SDK1.5 docs/billing/CLI/guides, not integration execution.

## 4. Indicative monthly costs

Verified quotes: workflow unit0.0002 credits; Worker request0.0000015/day0.01. Exact sleep/resume/overhead counts undocumented.

Hypothetical model:20 billed units/paid order incl notices,8/abandoned,25% extra abandoned,10% retry units; catch-up2units.0.0002×(2S+24.2N), S720/2,880; measure assumptions later.

|Paid|Abandoned expected|Logical notices|Hourly workflow credits|15-minute|
|---:|---:|---:|---:|---:|
|30|7.5|60|0.4332|1.2972|
|100|25|200|0.7720|1.6360|
|300|75|600|1.7400|2.6040|
|1,000|250|2,000|5.1280|5.9920|

Workflow-only before allowances, excludes compute/network/storage/email/provider/build. Pico0.0774192credits/hour,55.741824/720active hours: whole instance, not incremental checkout cost.15-minute polling may keep Cloud active; extra hours unknown. Email/API-read prices/total money unavailable. Pro20Cloud credits/month is not project remaining balance.

## 5. Email readiness

notify.tallentirehouse.com active; managed credential/project+preview present; current published email-runtime presence not directly verified. Historical managed production send1January confirms prior acceptance. Published Ziina credential separately verified; no secrets exposed.

Reuse managed branding/helper/contact recipient. Orders currently use missing Resend key/legacy HTML; no changes made. SDK0.20 stable keys/send_id/message_id/accepted-send slot lookup supported, helper drops IDs. Pro visible logs14days; older absence ≠ unsent. Key duration unknown. Logs/signed bounce/complaint/suppression supported, delivered/opened unavailable. Managed backoff/retry-after supported, exact email quota/price unknown. Retain local responsibility/uncertainty, no blind resend/suppression bypass; no sends.

## 6. Abuse protection

No checkout-specific limiter/CAPTCHA/idempotency found. Recommend shared context/one active attempt, deduplicated tabs, safely reconciled abandonment and suspicious hold count/age visibility. No IP/email-wide block/normal CAPTCHA; shared internet/repeat customers independent. New cookies/devices bypass dedupe: global immobilisation risk remains. No standard backend limiter; custom limits/services need approval. Non-blocking, not guarantee.

## 7. Commercial baseline

3 test orders:1paid/2pending;3distinct bindings/4lines/0holds/negatives. Shop:220.4m/9pieces (22balances); Studio5,896m/1piece (25). Reserved/damaged0. Ledger124:opening2/return3/sale27/sync52/transfer_in20/out20. POS21sales/2refunds/4voucher sales. Emails2pending/1queued(no connection),0attempts; alerts0/contact10.

MD5 sorted full-row JSON joined by newline; same query/serialization required later. No personal/payment values disclosed.

|Entity/count|Hash|
|---|---|
|Products77|1714fc28fafb0d76b183ce2b3bd362b3|
|Variants113|1c1b9b32ae0a548cc05d9e596bbdbd6e|
|Levels47|b16ed0bff5f8bc1df64fff384fc081c4|
|Ledger124|f73bced0511449a27745118eabed729b|
|Orders3|e6ce41eadc9aee2336a8d0f44f22c5cd|
|Lines4|1252ffcac48a3ff0a9f92c01cb3fc0fd|
|Till21|0c908b89f0d2299f4e664ba92b82aed4|
|Refunds2|06bf7b8c64dfda147b4224be770cc489|
|Vouchers4|158a8d6d05c36cbaf7e446a932b4c96f|
|Media150|c2bbcb8c284233ef44246fe6289304b6|
|Usages197|50a1e23482e157ca2c34715e74a97888|

Empty holds/alerts:d41d8cd98f00b204e9800998ecf8427e; function rules:b7593cc4ed9365cd8e76a181a778d124. RLS enabled, posting/holds service-only, transfers/corrections role-checked, ledger append-only; locking/deduction guard preserved. Identified hold defects remain. No records changed/history reopened.

## 8. Blockers/decisions/Phase1

BLOCKS PHASE1 IMPLEMENTATION: verify lost-creation identity/retry contract or explicitly accept conservative manual fallback; approve validation strategy/prove manifest fixture. Schema groundwork feasible, fullPhase1 not unconditionally ready.

BLOCKS LIVE ACTIVATION ONLY: expiry/terminal/pending guarantees; merchant/webhook secret/trustedIP; test-mode/isolation; hosted integration/deployment recovery; email key retention/current runtime; usage/health/cost validation.

NON-BLOCKING: suspicious-attempt refinement/measured cost precision. Capacity/peer ranges confirmed, execution not proved.

Admin input: independently verified merchant, safe test account/callback, manual-fallback acceptance and separate0B approval. POS5min only in principle/Phase3; no external monitor. UAE unchanged.

## 9. Phase0B proposal — separate approval

No implementation/production permission. Provider tests need new controlled sessions; read-only cannot demonstrate timing/faults. Test:true charge-free documented, merchant webhook isolation unverified; never replace live hook. All initial tests use /tmp evidence, no Cloud rows/email.

|Test/interaction|Records; expected proof|
|---|---|
|SDK manifest/Vite fixture|/tmp install/build only; prove validation/plugin, no external records.|
|Reference/mode/identical totals|Two POST test intents/GET; provider records, prove distinct exact identities.|
|Expiry/unpaid/pending|POST test intents/GET around expiry; provider records, prove terminal/in-flight rules; supported pending simulation required.|
|Lost response|POST with response loss; retry only after supported contract; provider record(s), prove same ID or safe uncertainty/manual recovery.|
|Return placeholder|Test page/redirect capture+GET; provider intent, prove ID/reference, no live binding.|
|HMAC/IP/retries|Separate approved test account/hook/events/temporary endpoint; prove signature/source/retries. Blocked without isolation.|
|Recovery/deployment/limits|Local engine/DB doubles, no external records; prove responsibility/lease/version recovery. Hosted tests require later scope.|
|Email accepted/save failure|Doubles/existing logs only; prove responsibility/uncertainty, not provider retention. No send/upload.|

Costs: test payments documented uncharged, execution/network unknown. Cleanup exact harness/endpoint after redacted evidence; intents expire, no undocumented deletion/refund, provider history may remain. Test-hook cleanup separately approved. No live registration/real charge/existing record changes. Mocks cannot prove hosted guarantees.

## 10. Conclusion

Phase0A complete. Capacity/package peers/managed infrastructure support controlled verification; lost-intent discovery/expiry/terminal/isolation unverified. Await0B/design approval, no Phase1/live activation.
