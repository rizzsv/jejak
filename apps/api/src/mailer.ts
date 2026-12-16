import { z } from "zod";
import type { AppConfig } from "./config";
import { log, maskEmail } from "./log";
import { renderMagicLinkEmail } from "./magic-link-email";

export interface MagicLinkMessage {
  to: string;
  url: string;
}

export interface Mailer {
  sendMagicLink(message: MagicLinkMessage): Promise<void>;
}

export class MailerError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "MailerError";
  }
}

const resendResponseSchema = z.object({ id: z.string() });

/** Sends through the Resend REST API (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendMailer(apiKey: string, from: string): Mailer {
  return {
    async sendMagicLink({ to, url }) {
      const email = renderMagicLinkEmail(url);
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: [to],
          subject: email.subject,
          html: email.html,
          text: email.text,
        }),
      });
      if (!response.ok) {
        // Resend error bodies describe the problem without echoing the key.
        const detail = await response.text();
        throw new MailerError(
          `Resend rejected the email: ${detail.slice(0, 300)}`,
          response.status,
        );
      }
      const parsed = resendResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new MailerError("Resend returned an unexpected response body", response.status);
      }
      log("info", "mail.magic_link.sent", { to: maskEmail(to), providerId: parsed.data.id });
    },
  };
}

/**
 * Local development only: writes the link to the `wrangler dev` log instead of sending email.
 * Never used when ENVIRONMENT is preview or production (config validation requires RESEND_API_KEY there).
 */
export function createDevLogMailer(): Mailer {
  return {
    sendMagicLink({ to, url }) {
      log("info", "mail.magic_link.dev_outbox", { to: maskEmail(to), url });
      return Promise.resolve();
    },
  };
}

export function createMailer(config: AppConfig): Mailer {
  if (config.RESEND_API_KEY !== undefined) {
    return createResendMailer(config.RESEND_API_KEY, config.MAIL_FROM);
  }
  return createDevLogMailer();
}
