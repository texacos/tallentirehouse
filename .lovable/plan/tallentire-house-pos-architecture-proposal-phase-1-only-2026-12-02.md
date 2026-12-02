# Tallentire House POS — Architecture Proposal (Phase 1 only)

Approving this plan approves the architecture and Phase 2 only. Nothing is built for the till until then, and no existing shop data is changed destructively.

## 1. Current state (audited)
- Web app: one TanStack Start app (shop + /admin dashboards) on Lovable Cloud (Postgres, Auth, Storage, server functions, scheduled jobs).
- Catalogue: `products` table, 17 products (1 variable). Variants live inside a JSON column on the product, each with its own SKU, price, stock, colour, size, barcode field. Single `stock` / `total_stock` number — no locations.
- Categories: text array on each product, hierarchy defined in code, not in the database. Moving categories into the database (with order, parent, image) is the first step of Phase 2, before any till work, because both the till's picture navigation and the webshop menus depend on it.
- Orders: `orders` + `order_items`, online only, Ziina payments, USD, stock deducted server-side on payment.
- Roles: `user_roles` with only `admin` and `user`.
- Already present and reusable: product images with responsive versions on storage, admin audit log, product revision history, weekly USD/LKR rate (`currency_rates`), shipping engine, CSV import/export, transactional email.
- Missing: locations, registers, staff roles, customers table, discounts, vouchers, VAT, payments ledger, returns, till sessions, accounting.

## 2. Key limitations
- Variants inside JSON cannot be locked row-by-row. Even with one till, the till and the webshop can sell the same last unit at the same moment. They must become real rows.
- One stock number cannot represent Shop vs Studio vs Online.
- Two roles are too coarse for assistant / manager / accountant / owner.
- Prices are stored as decimals in USD only; the shop trades in LKR.

## 3. Proposed architecture
```text
 Webshop (public) ─┐                    ┌─ /pos  (staff, full-screen, installable)
                   ├── same database ───┤
 /admin (owner)  ──┘   products, variants, stock, orders, payments, ledger
                         │
              server functions only (no direct table writes from browsers
              for money or stock) + row-level security + audit log
```
- One database, one product/inventory truth. The POS is a separate area (`/pos`) with its own staff login, PIN unlock and layout; staff never see /admin.
- Every money or stock change goes through one server-side "post transaction" function that runs in a single database transaction, locks the stock rows, recomputes prices from the database (browser prices ignored) and writes an append-only record.
- Separate backend isolation (a second project) is not recommended now: it doubles the catalogue and sync risk. Isolation is done with roles, row-level security and server-only functions. Can be revisited later.

## 4. Database model (new tables; existing ones kept)
- Catalogue: `categories` (tree), `product_variants` (rows, migrated from JSON, JSON kept as deprecated), `product_attributes` (flexible key/value), `product_components` (sets, later). Unit type per variant: piece / metre (3 decimals) / unique.
- Locations: `locations` with two rows, SHOP (Galle Fort) and STUDIO (Mihiripenna); `registers` with one till at the SHOP. Kept as tables so a later location or till needs no rebuild.
- Inventory: `inventory_levels` (variant × location: on hand, reserved), `inventory_movements` (append-only: sale, return, transfer, adjustment, damage, count). Stock levels are derived from movements and kept in sync by the posting function.
- Sales: `sales` (channel, location, register, staff, currency, rate used, status), `sale_lines`, `payments` (method, amount, currency, reference), `returns` / `return_lines`. Online orders keep the current tables and also post movements.
- People: `customers` (optional at till), `staff_profiles` (PIN hash, home location).
- Promotions: `discounts`, `vouchers` + `voucher_ledger` (balance = sum of entries), `store_credit_ledger`.
- Tills: `till_sessions` (open float, counted cash, variance), `cash_movements` (pay-in / pay-out).
- Accounting: `ledger_entries` (double-entry style: account, debit, credit, sale/payment ref), `financial_periods` (closed periods are locked).
- Completed sales are never edited; corrections are new reversing records.

## 5. Roles and permissions
- Extend the role list: `owner`, `manager`, `accountant`, `assistant` (current `admin` maps to owner).
- Assistant: sell, hold/resume, own discount limit, cash/card/transfer, print receipt. No refunds without manager approval.
- Manager: refunds, returns, overrides, stock transfers/counts, close till, reports for own location.
- Accountant: read-only finance, exports, period close. No selling, no stock edits.
- Owner: everything, staff and settings.
- Staff sign in with email + password per device, then a 4–6 digit PIN to unlock/switch user; auto-lock after inactivity. Manager approvals by PIN at the till. All enforced in the database and server functions, and tested at that level.

## 6. Multi-location inventory
- Each sale deducts its own location; online sells from locations marked "online" (choice needed, see §12). Transfers are two movements (out/in) in one transaction. Damaged returns go to a non-sellable "damaged" state. Unique items have stock max 1 and are locked on add-to-cart at the till.

## 7. Currency, VAT and accounting
- Base/accounting currency LKR (to confirm). Prices stored per variant in LKR and USD (or USD derived by rate). Each sale stores the exact rate and its date; history never changes.
- Prices VAT-inclusive; VAT extracted per line with a fixed rounding rule; rate held in settings with effective dates.
- Ledger entries for sales, VAT, discounts, voucher liability, store credit, refunds, cash variance. Exports: CSV/Excel and PDF Z-reports; accounting-package export format to confirm.

## 8. Offline strategy
- The POS installs as an offline-capable web app. Catalogue, images and prices are cached on the device.
- Offline sales: cash and external card terminal only; no refunds, vouchers or discounts above a limit. Each sale gets a unique ID made on the device, is stored encrypted-at-rest in the browser and is sent when back online; the server ignores duplicates of the same ID.
- Honest limits: offline the tills cannot see each other's stock, so the last unit can be oversold; these are flagged as conflicts for a manager. Clearing browser data on a device loses unsent sales — the till warns loudly while anything is unsent. Offline only works on a device that was signed in online first.

## 9. Security
- Server-side price and stock calculation, row-level security on every table, append-only audit and ledger tables (no update/delete grants), staff rate limiting and lockout, session timeouts, manager approvals logged, nightly security scan review. No claims of PCI or legal compliance — card data never touches our system (external terminal).

## 10. Backups and recovery
- Lovable Cloud runs automatic daily database backups; restore is not self-service, so add our own scheduled export (nightly CSV/JSON of sales, ledger, stock) to owner-controlled storage, plus monthly restore drills on a copy.

## 11. External services and hardware
- Card payments: a standalone terminal from your bank (amount typed in, reference recorded) — no integrated terminal: the bank does not offer one and the hardware is not available. Staff confirm each card payment by hand, and the daily close compares the till's card total with the bank terminal's report.
- Receipt printer: 80 mm thermal printer printing through the browser print dialog (works broadly); direct silent printing needs a print helper app — later.
- Barcode scanner: any USB/Bluetooth scanner in keyboard mode. Cash drawer: printer-triggered drawer.
- Optional: email receipts via the existing email setup once the sender domain is verified.

## 12. Business decisions (answered)
1. VAT: registered, 18%. VAT is recorded on card and bank-transfer payments; on cash sales only when the customer asks for a VAT invoice. (Please confirm this treatment with your accountant; the system will mark each cash sale as VAT / no-VAT so reports stay traceable.)
2. Currency: till currency LKR; USD and EUR cash also accepted (tourists). The till shows the amount due in each, records the rate used, and gives change in LKR. EUR/LKR needs its own weekly rate alongside the existing USD/LKR rate.
3. Locations: STUDIO in Mihiripenna (production, holds stock) and SHOP in Galle Fort (sales). Stock is held in both: fabrics mostly at the STUDIO, manufactured products at the SHOP. Online orders are packed at the STUDIO, so online availability counts stock at both locations, and an online order for SHOP stock creates a transfer to the STUDIO for packing.
4. Devices: one PC in the SHOP, one register to start.
5. Cards: external online card terminal from your Sri Lankan bank; the till records amount and terminal reference, no direct connection.
6. Accounting: Zoho Books and Excel — exports in Zoho Books import format plus Excel.
7. Pricing: LKR (and EUR) prices calculated from the USD price using the current rate, with a fixed rounding rule (to confirm).

## 13. Phases and acceptance criteria
- Phase 2 — Data and security: categories, variant rows (migrated, verified counts match), locations, inventory levels/movements, new roles, staff accounts, audit. Accept: webshop works unchanged; stock totals identical before/after; role tests at database level pass.
- Phase 3 — POS screen and product finding: /pos login + PIN, search, image category grid, variant picker, cart, hold/resume. Accept: a new person finds and adds a product unaided.
- Phase 4 — Checkout: cash with change, external card, bank transfer, split payments, receipts, stock deduction per location. Accept: concurrent last-unit test cannot oversell; totals reconcile.
- Phase 5 — Discounts, vouchers, store credit, customers, returns/exchanges.
- Phase 6 — Transfers, stock counts, damage, reorder views.
- Phase 7 — Till open/close, ledger, VAT, reports, exports, period close.
- Phase 8 — Offline mode, barcode, printer/drawer.
- Phase 9 — Security, recovery and first-time-user acceptance tests; staff and technical documentation.

## Technical details
- Migrations are additive only; `products.variants` JSON stays (marked deprecated) until the webshop reads from `product_variants`.
- Posting function: `post_sale(payload, idempotency_key)` SECURITY DEFINER in a private schema, called only by a server function after role check; uses `SELECT … FOR UPDATE` on `inventory_levels`.
- Money as numeric(14,2), quantities numeric(12,3); integer minor units in the client.
- Offline queue in IndexedDB with service worker; idempotency key = device id + ULID.
