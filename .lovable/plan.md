# Phase 0A — read-only readiness report

2 January 2027. Phase 0A completed: source/docs/package metadata, workspace/Cloud reads and a read-only published checkout configuration request. No implementation, package install/upgrade, payment creation, financial transaction, webhook change, email, publishing or record repair. Agreed designs/holds retained; preferred catch-up is 15 minutes. August investigation remains closed.

## 1. Ziina capability evidence

A official documentation; B application; C historical/local evidence; D controlled test needed; E provider clarification needed; F unavailable in reviewed contract (not proof no undocumented capability).

Application uses `https://api-v2.ziina.com/api`: POST `/payment_intent`, GET `/payment_intent/{id}`. OpenAPI metadata version1.0.0 is the specification version, not a different endpoint generation.

| Capability | Evidence/classification |
|---|---|
| Create/retrieve | A/B; current private-key server client uses both. |
| Expiry | A: future Unix-millisecond string; no documented maximum found. B: current creation does not send expiry. D: exact enforcement. |
| Unpaid after expiry / processing at expiry | D/E: authoritative resulting state, terminality and in-progress completion rules not established. |
| Status vocabulary | A: requires_payment_instrument, requires_user_action, pending, completed, failed, canceled. Failed/canceled irreversible terminal-unpaid guarantee remains D/E. |
| Creation retries / operation_id request | E: response describes client-generated retry identity but create request schema omits it; no documented create Idempotency-Key. Not safe to assume. |
| Merchant reference | A: message/return URLs accept merchant text; GET returns message/URLs. D: unique reference echo/matching. No dedicated unique-reference field/constraint documented. |
| Lookup by merchant reference | F: no such retrieval exposed in published contract; `/log` is POST logging, not payment search. E: ask Ziina about supported alternatives. |
| Return substitution | A: `{PAYMENT_INTENT_ID}` in success/cancel URLs. D: actual substitution/recovery. |
| Merchant verification | A: GET account_id. B: current settlement does not compare expected account/amount/currency. Expected merchant must be independently confirmed; account lookup docs are OAuth-only. |
| Test/live | A: create test:true is documented charge-free. B: app persists is_test. Published read-only getCheckoutMode returns test:true/configured:true. GET schema has no test field; D/E: supported independent mode evidence. |
| Webhook authentication | A: raw-body SHA256 HMAC/X-Hmac-Signature and source-IP allowlist. B: handler currently checks neither. Trusted proxy-IP contract and existing registration secret remain unverified. |
| Webhook retries | A: three retries following non-OK response; intervals/exhaustion timing not specified. B: success currently need not imply durable follow-up. D: actual retry delivery. |
| Local payment bindings | C: three populated, distinct intent values; zero duplicate bindings. Not verification of provider truth. |

Official references: [create](https://docs.ziina.com/api-reference/payment-intent/create), [GET](https://docs.ziina.com/api-reference/payment-intent/get), [payment guide](https://docs.ziina.com/api-reference/payment-intent), [webhooks](https://docs.ziina.com/api-reference/webhook), [account](https://docs.ziina.com/api-reference/account), [OpenAPI](https://docs.ziina.com/api-reference/payment-service-openapi.json).

## 2. Exact order association and lost response

Known provider ID must bind uniquely to a local attempt; identical amount/products/time never identify an order. Proposed recovery uses a server-generated attempt UUID in saved creation message and unique return URL, then authoritative GET matching that reference/account/amount/currency. Echo behaviour is D, not already verified.

If response is lost, a known ID from authenticated webhook/documented return may permit matching. Without ID/event/return and without reference lookup, unattended automatic discovery is not established. Keep creation uncertain/stock protected; no second chargeable create. Admin obtains candidate ID from Ziina records, GET-verifies exact reference plus merchant/amount/currency and audits binding. Ambiguous matches require Ziina clarification, not guessed reconciliation/refund.

## 3. Workflow compatibility and entitlement

Verified stack: React19.2, Start1.168.60, Router1.170.41, Vite7.3.1+, TypeScript5.8.3+, Zod3.24.2. SDK1.5.0 peer ranges Vite>=7.3.1<9/TS>=5.4 match; package not installed, no workflows registered.

Only new direct package proposed: @lovable.dev/workflows-sdk@1.5.0; existing Vite configuration needs plugin integration later. Published package lists transitive gateway, standard-schema, workflow-core and jose dependencies. No shared Zod upgrade necessary: SDK input/output schemas are optional; retain existing Zod validation in server/step boundaries. Zod3 cannot directly supply required Standard JSON Schema conversion. Manifest/integration build remains untested, not proven by peer matching.

Pro active; workspace scheduled allowance20,000/month, consumption0/app0/other apps0. Event/person/app starts excluded. Hourly720/month vs 15-minute2,880/month: both fit; preferred15-minute leaves17,120 capacity. Event/deadline runs primary; catch-up bounds missed starts, not every payment poll. Minimum5 minutes; hourly start offset≤5 minutes; schedules production-only.

SDK evidence: durable step/sleepUntil/startRun/getRun; step default2min/max10min,128MB,1MiB result/2MiB input; recommend <~1,000 operations, not hard cap. Default one attempt; configurable retry includes first attempt. Start/read/cancel/deliver100each/sec/project. Published runs keep original versions/helpers; preview saves cancel. Undocumented: total lifetime/retry cap, unfinished retention SLA and exact sleep/resumption billing units. Preserve local responsibility before start; leases/guarded recovery reclaim failed or unstarted work after interruption/deployment/limits. Never release stock because engine or budget fails.

Evidence: actual package.json/vite.config.ts; published SDK1.5 package/workflows.md/steps.md/runs-api.md; billing result; workflows CLI/project allowance guide. No full runtime compatibility test executed.

## 4. Indicative monthly operating costs

Current Cloud quote: workflow unit0.0002 credits (`step_attempt_or_run_overhead_unit`); Worker request0.0000015 credits, Worker day0.01 credits. Exact sleep/resume/overhead counts undocumented.

Hypothetical planning model, not measured billing:20 billed units/paid order (including notifications),8/abandoned checkout,25% extra abandoned checkouts,10% extra retry units; each catch-up2 units. Formula0.0002×(2S+24.2N), S720 or2,880. These unit assumptions must be measured in 0B/later integration.

| Paid/month | Expected abandoned | Logical notices | Hourly workflow credits | 15-minute workflow credits |
|---:|---:|---:|---:|---:|
|30|7.5|60|0.4332|1.2972|
|100|25|200|0.7720|1.6360|
|300|75|600|1.7400|2.6040|
|1,000|250|2,000|5.1280|5.9920|

Workflow component only, before allowances; excludes Cloud compute/network/storage, email/provider fees and implementation. Pico compute quote0.0774192 credits/hour or55.741824 for720 continuously-active hours: whole-instance scenario, not incremental checkout cost. 15-minute checking can keep Cloud active; incremental hours unknown. Email/API-read prices unavailable; total monetary forecasts cannot be responsibly supplied. Workspace Pro allowance20 Cloud credits/month is not this project’s remaining balance.

## 5. Managed email readiness

notify.tallentirehouse.com active. Managed credential configured/project and present/preview; published email runtime presence not directly observable through existing feature. Historical managed production send recorded1January confirms prior acceptance, not current guaranteed delivery. Published Ziina credential presence separately verified; no secrets exposed.

Managed helper/templates/branding reusable; contact recipient unchanged. Order sender currently uses absent Resend key and separate legacy HTML; migrate later, not now. SDK0.20 supports stable keys, send_id/message_id and accepted-send lookup during slot request; helper discards IDs. Visible Pro logs14days; older absence cannot prove unsent. Key retention duration unknown. Logs/signed bounce/complaint/suppression supported; delivered/opened unavailable. Managed backoff, rate-limit retry-after; exact Pro email allowance/price unknown. Local task responsibility survives failed/uncertain acceptance; no blind resend or suppression bypass. No send test executed.

## 6. Lightweight abuse protection

No checkout-specific rate limit/CAPTCHA/idempotency found. Recommend shared server checkout context, one active chargeable attempt/context, deduplicated tabs/retries and visible unusual hold counts/ages; resolve abandoned known-unpaid attempts safely. Do not block by shared IP/email or require CAPTCHA for normal customers. Fresh cookies/devices bypass context protection: global malicious immobilisation remains a risk. No standard backend limiter available; custom throttling/external services require separate approval. Recommendation non-blocking, not a security guarantee.

## 7. Current commercial baseline

Three website test orders:1paid/2pending;3distinct bindings;4lines;0holds/negative levels. Stock: Shop12 metre balances220.4m +10 piece balances9pieces; Studio24 metre balances5,896m +1piece balance1piece. All reserved/damaged0. Ledger124: opening2,return3,sale27,sync52,transfer_in20,transfer_out20. POS21sales/2refunds/4voucher sales. Order emails2pending/1queued(no connection),0attempts. Threshold alerts0; contact messages10. No customer data/payment values disclosed.

Opaque MD5 baselines: sorted full-row JSON joined by newline; use same query/serialization in later comparisons, not earlier differently defined hashes.

| Entity/count | Fingerprint |
|---|---|
|Products77|1714fc28fafb0d76b183ce2b3bd362b3|
|Variants113|1c1b9b32ae0a548cc05d9e596bbdbd6e|
|Levels47|b16ed0bff5f8bc1df64fff384fc081c4|
|Ledger124|f73bced0511449a27745118eabed729b|
|Orders3|e6ce41eadc9aee2336a8d0f44f22c5cd|
|Lines4|1252ffcac48a3ff0a9f92c01cb3fc0fd|
|Till sales21|0c908b89f0d2299f4e664ba92b82aed4|
|Refunds2|06bf7b8c64dfda147b4224be770cc489|
|Voucher sales4|158a8d6d05c36cbaf7e446a932b4c96f|
|Media assets150|c2bbcb8c284233ef44246fe6289304b6|
|Media usages197|50a1e23482e157ca2c34715e74a97888|

Holds/alerts empty hash d41d8cd98f00b204e9800998ecf8427e. Relevant function definitions hash b7593cc4ed9365cd8e76a181a778d124. RLS enabled for orders/holds/levels/ledger/till/alerts; posting/hold functions service-only; transfer/correction authenticated role checks; ledger append-only trigger. Existing holds/posting lock stock and deduction guard remain, with identified hold-consistency defects. Baseline read only; no historical investigation reopened.

## 8. Outstanding decisions and Phase 1 readiness

BLOCKS PHASE 1 IMPLEMENTATION: select verified lost-creation identity/retry contract or explicitly accept conservative manual uncertainty handling; approve optional-schema validation/integration strategy and prove manifest fixture. Foundational schema work is feasible, but full Phase1 is not unconditionally ready.

BLOCKS LIVE ACTIVATION ONLY: expiry/terminal/pending guarantees; trusted webhook IP/secret and merchant confirmation; test/live evidence and isolated testing; production integration/deployment recovery; managed acceptance retention/current runtime verification; usage/health/operational cost validation.

NON-BLOCKING RECOMMENDATION: suspicious-attempt visibility/refinement; more precise measured cost assumptions. 15-minute schedule capacity/peer ranges confirmed, not execution guarantees.

Administrator input: independently verified merchant account; safe test-account/callback arrangements; acceptance of manual fallback if provider cannot discover lost IDs; separate0B permission. Five-minute POS design accepted only in principle/Phase3 separately; no external monitoring requested. UAE methodology unchanged.

## 9. Proposed Phase 0B — not authorised or executed

Approval must be separate and limited to these tests, not Phase1 implementation/production changes. Documentation/clarification first; never replace current live webhook. Charge-free test:true documented, but this merchant’s isolated test-webhook routing is unverified. Webhook tests require a separate safe test account/registration or remain blocked.

| Test/purpose | Interaction, records, expected evidence |
|---|---|
|Package/manifest compatibility|Temporary harness outside repo; SDK1.5 installation/build there only, no provider/Cloud records. Prove validation/manifest/Vite fixture; retain logs then delete harness.|
|Reference/mode/identical totals|Two POST payment_intent(test:true), GET IDs; two provider test records, local /tmp evidence only. Distinct references/IDs/mode and no wrong association.|
|Expiry/unpaid/pending|Create isolated test intents with future expiry, GET before/after; provider records, no Cloud rows. Establish exact status/terminal/late-processing rules; pending test requires supported provider simulation.|
|Lost creation response/retry|Fault-injected response loss in /tmp harness; repeat only after provider-supported idempotency contract confirmed. Provider test record(s), no commercial rows; prove same identity or safe uncertain/manual state.|
|Return substitution|Test-mode page/redirect capture; provider test intent, /tmp evidence. Match returned ID/reference after authoritative GET; no production order binding.|
|HMAC/source/retry delivery|Separate approved test webhook/account only; provider test events/registration, temporary endpoint evidence. Verify raw signature/trusted IP and retries; cannot use live registration.|
|Recovery/deployment/limit faults|Local isolated engine/DB doubles initially; no external effects. Demonstrate persisted responsibility/lease restart/version/limit refusal; real hosted integration needs later scoped approval.|
|Email acceptance/save failure|Local SDK doubles and existing read-only logs only, no send/upload. Verify responsibility/uncertainty recovery; key duration requires platform clarification, not simulated proof.|

Provider test payments documented uncharged; other execution/network costs possible/unknown. No Cloud commercial/test rows in initial0B proposal. Cleanup: expire test intents; no undocumented delete/refund API, provider history may remain. Remove only exact temporary harness/endpoint after preserving redacted evidence; separate test registration cleanup only if explicitly approved. No live registration, email, real charge or existing record changes.0B cannot establish hosted production guarantees by mocks alone.

## 10. Conclusion

Phase0A complete. Platform/package capacity and managed infrastructure support proceeding toward controlled verification; automatic lost-intent discovery and provider expiry/terminal/isolation guarantees remain unverified. Await separate0B/design approval; no Phase1 implementation or live activation authorised.
