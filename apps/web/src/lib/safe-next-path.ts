/**
 * Returns `value` only when it is a same-origin path (e.g. "/p/WEB/board"), otherwise null.
 * Used for the `next` search param after login so it can never become an open redirect.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (hasControlCharacter(value)) return null;
  // Parse against a dummy origin: anything that escapes it is not a plain path.
  const parsed = new URL(value, "https://jejak.invalid");
  if (parsed.origin !== "https://jejak.invalid") return null;
  if (parsed.pathname.startsWith("/login")) return null;
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) < 0x20 || value.charCodeAt(index) === 0x7f) return true;
  }
  return false;
}
