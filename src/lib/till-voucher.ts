/**
 * Gift voucher codes.
 *
 * Codes are printed on a slip and typed in at the till, so they avoid characters that
 * are easy to confuse (0/O, 1/I/L) and are grouped in fours for reading aloud.
 */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const GROUPS = 3;
const GROUP_SIZE = 4;

export const VOUCHER_CODE_LENGTH = GROUPS * GROUP_SIZE + GROUPS - 1;

/** `GV-XXXX-XXXX-XXXX` drawn from the browser's or the server's random source. */
export function newVoucherCode(random: () => number = Math.random): string {
  const groups: string[] = [];
  for (let g = 0; g < GROUPS; g++) {
    let group = "";
    for (let i = 0; i < GROUP_SIZE; i++)
      group += ALPHABET[Math.min(ALPHABET.length - 1, Math.floor(random() * ALPHABET.length))];
    groups.push(group);
  }
  return `GV-${groups.join("-")}`;
}

/** Tolerates the way a code arrives off a printed slip or a scanner. */
export function normalizeVoucherCode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[\s_-]+/g, "")
    .replace(/^GV/, "")
    .slice(0, GROUPS * GROUP_SIZE);
  if (!cleaned) return "";
  const groups: string[] = [];
  for (let i = 0; i < cleaned.length; i += GROUP_SIZE) groups.push(cleaned.slice(i, i + GROUP_SIZE));
  return `GV-${groups.join("-")}`;
}

export function isVoucherCode(code: string): boolean {
  return /^GV-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}(-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}){2}$/.test(
    code,
  );
}

/** Vouchers and store credit are kept in LKR and never expire. */
export const VOUCHER_CURRENCY = "LKR";
