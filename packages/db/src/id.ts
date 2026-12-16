const CROCKFORD_BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * ULID-style id: 10 chars of millisecond timestamp + 16 chars of randomness (26 chars).
 * Sorts by creation time, which keeps keyset pagination stable.
 */
export function createId(now: number = Date.now()): string {
  let time = "";
  let remaining = now;
  for (let i = 0; i < 10; i++) {
    time = (CROCKFORD_BASE32[remaining % 32] ?? "0") + time;
    remaining = Math.floor(remaining / 32);
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let random = "";
  for (const byte of bytes) {
    random += CROCKFORD_BASE32[byte % 32] ?? "0";
  }
  return time + random;
}
