type LogLevel = "info" | "warn" | "error";

/**
 * Structured JSON logs for Workers Logs. Never pass passwords, tokens, secrets, session ids
 * or full email addresses in `fields`.
 */
export function log(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** "rizq@example.com" -> "r***@example.com", for logs that need to tell requests apart. */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

export function describeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return { errorName: error.name, errorMessage: error.message, stack: error.stack };
  }
  return { errorValue: String(error) };
}
