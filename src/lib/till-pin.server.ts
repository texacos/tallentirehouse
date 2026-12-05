export async function digestToken(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function newTillToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export const PIN_CHECK_UNAVAILABLE =
  "PIN check unavailable. This is a system problem, not a wrong PIN. Please call the owner.";

export async function verifyTillPin(pin: string, stored: string): Promise<boolean> {
  return (await checkTillPin(pin, stored)) === "ok";
}

/**
 * "ok" / "wrong", or "unavailable" when the server cannot run the check
 * (bad stored hash, runtime crypto failure). Each PIN is checked with the
 * iteration count it was saved with, so raising the strength for new PINs
 * never breaks existing ones. Unavailable must never count as a failed attempt.
 */
export async function checkTillPin(
  pin: string,
  stored: string,
): Promise<"ok" | "wrong" | "unavailable"> {
  const [kind, iterations, salt, hash] = stored.split("$");
  const count = Number(iterations);
  if (
    kind !== "pbkdf2" ||
    !salt ||
    !hash ||
    !Number.isInteger(count) ||
    count < 10000 ||
    count > 1_000_000
  )
    return "unavailable";
  try {
    const saltBytes = Uint8Array.from(atob(salt), (c) => c.charCodeAt(0));
    const expected = Uint8Array.from(atob(hash), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(pin),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const actual = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: count },
        key,
        256,
      ),
    );
    let difference = expected.length ^ actual.length;
    for (let i = 0; i < actual.length; i++) difference |= (actual[i] ?? 0) ^ (expected[i] ?? 0);
    return difference === 0 ? "ok" : "wrong";
  } catch (e) {
    console.error("Till PIN check failed", e);
    return "unavailable";
  }
}
