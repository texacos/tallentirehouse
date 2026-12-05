# Till daily closing (open the day, close the day, reconcile)

## What staff will see
1. **Open the day**: when the first person unlocks the till in the morning, they're asked to enter the opening cash float in LKR, and in USD and EUR if any is held. Sales can't start until the day is open.
2. **During the day**: a "Day so far" button shows running totals: sales, refunds, vouchers sold, discounts, and how much was taken by cash (per currency), card, bank transfer, voucher and store credit.
3. **Close the day**: staff count the drawer per currency. The till shows what was **expected** (float + cash in − refunds paid in cash − LKR change given) next to what was **counted**, and the difference.
4. **Card check**: staff enter the card total from the bank terminal's end-of-day report. The till compares it with the card payments that were confirmed manually and shows any difference.
5. **Bank transfers**: listed with their references so they can be checked against the bank statement later.
6. **Differences**: any cash or card difference needs a short note. A difference above a set limit needs a manager's PIN before the day can be closed.
7. **Cash kept and banked**: staff enter how much cash stays in the drawer as tomorrow's float. The rest is recorded as taken to the bank or the safe.
8. **Z-report**: once closed, a printable 80 mm end-of-day summary (and an A4 view in Admin). A closed day is locked and can't be edited. Tomorrow's opening float is filled in from the cash kept. Every day is also kept permanently in the database as a record of its own: opening and closing times, who opened and closed it, the float, every total by payment type and currency, counted and expected amounts, differences and notes. Each sale, refund and voucher sale is linked to its day, so a reports dashboard can later group sales by day, week, month, staff member, product or payment type without going back to the receipts.

## Admin
- **Admin → Daily closings** (for looking back only; you never need to be in the Shop, because staff open and close each day at the till themselves, and you can check from anywhere whenever it suits you): a list of days with status, expected and counted amounts, differences, who closed each day, and who approved. Open a day to see its full report and reprint it.
- Shows a warning if a day was never closed (for example, the till was left open overnight).

## Rules (to confirm)
- One day per till (there's one till, at the Shop).
- Any active till user can open and close the day. A manager PIN is needed only when a difference goes over the limit (suggested limit: LKR 1,000 or the same value in other currencies).
- Expected cash is worked out on the server from the sales, refunds and voucher records. Staff can never type it in.
- Sales posted while the day is open belong to that day. After closing, the next sale needs a new day to be opened.
- All money is shown with thousands separators.

## Technical details
- New `till_days` table: register_id, opened_at/by, opening float per currency, closed_at/by, counted cash per currency, card terminal total, expected values (snapshot), differences, note, approver, float kept, cash banked, and a status of open or closed. A partial unique index allows only one open day per register. Grants go with the table, RLS is admin-read only, and writes happen only through server functions.
- `till_day_id` added to `till_sales`, `till_refunds` and `till_voucher_sales`. It's set inside the posting functions, which refuse to post when no day is open. Existing rows stay null.
- Service-role `close_till_day`: locks the day, computes expected totals from the `payments` JSON (per method and currency, with change in LKR), stores the snapshot and sets the day to closed. It's idempotent.
- Manager approval reuses the `till_approvals` single-use PIN flow.
- Server functions go in `till.functions.ts`, the UI in `TillDayOpen`/`TillDayClose` components, and the admin pages in `admin.closings` routes.
- The reconciliation math goes in `src/lib/till-day.ts` with unit tests: expected cash per currency, the card difference, and the approval threshold.
- Update `roadmap.md` and the AGENTS.md rule.
