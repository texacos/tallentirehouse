export async function digestToken(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function newTillToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function verifyTillPin(pin: string, stored: string): Promise<boolean> {
  const [kind, iterations, salt, hash] = stored.split("$");
  const count = Number(iterations);
  if (
    kind !== "pbkdf2" ||
    !salt ||
    !hash ||
    !Number.isInteger(count) ||
    count < 10000 ||
    count > 100000
  )
    return false;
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
    return difference === 0;
  } catch {
    return false;
  }
}
