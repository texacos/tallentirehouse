# Fix till PIN login and PIN reset

## What happened
Your PINs were not changed. The server that checks PINs was updated and now refuses the strength setting used to scramble the saved PINs. Because of that:
- Every PIN check fails, so the till says "Incorrect PIN" even when the PIN is right.
- Saving a new PIN fails for the same reason, so you see "Could not save PIN".

Records checked: Carsten's and Duminda's saved PINs have not been touched since they were created (Duminda's record last changed when he was reactivated on 4 Dec). The reset attempts this morning were refused with the server's limit message.

## Fix
1. Save new PINs with a strength setting the server accepts (the highest it allows).
2. Make PIN checks accept that setting.
3. Show a clear message on the Staff page if saving a PIN ever fails again, instead of the general one.
4. Add a small test that a PIN saved this way is accepted at the till and a wrong PIN is refused.

## After the fix (your step)
The old saved PINs can't be checked on this server any more, so each person needs a new PIN once:
- In Admin → Staff, set a new PIN for yourself and for Duminda (you may reuse the same digits).
- Then unlock the till with it. Failed-attempt counters are cleared when a PIN is set.

## Technical details
- Cause: `hashPin` in `src/lib/staff.server.ts` uses PBKDF2 with 120,000 iterations; the Worker runtime now throws "iteration counts above 100000 are not supported". `verifyTillPin` catches the throw and returns false.
- Change `ITER` to 100_000 and the upper bound in `verifyTillPin` (`src/lib/till-pin.server.ts`) to 100,000. Existing 120,000 hashes are unverifiable on this runtime and must be re-set.
- Map hashing failures in `setStaffPinFn` / staff creation to a readable error.
- Record in AGENTS.md: PIN PBKDF2 iterations must stay ≤ 100,000 (Worker limit).
