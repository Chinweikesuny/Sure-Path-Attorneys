/**
 * Email abstraction for Sure Path Attorneys.
 *
 * Phase 7 introduces the *first* email architecture in the application. It is
 * deliberately small, provider-agnostic and honest about what it did and did
 * not do:
 *
 *   - No provider configured  → `isEmailConfigured()` is false and every send
 *     returns a non-`ok` result. Nothing ever claims an email was delivered.
 *   - Provider configured     → messages are dispatched through the transport;
 *     `ok` is only returned after the provider confirms acceptance (HTTP 2xx).
 *
 * The transport currently supports Resend via its REST API (no SDK dependency).
 * Adding SMTP or another provider is a matter of adding a transport here — the
 * public entry points (`sendEmail`, `sendEnquiryNotifications`) do not change.
 *
 * Credentials remain in environment variables only; they are never logged and
 * never committed. See `.env.example` for the Phase 7 configuration contract.
 */

import "server-only";

export type EmailMessage = {
  to: string[];
  subject: string;
  text: string;
  /**
   * Optional HTML body (Phase 23). When present it is sent alongside the text
   * body so mail clients can render rich content. Existing text-only callers
   * are unaffected. HTML is assumed to be pre-sanitized by the caller.
   */
  html?: string;
};

export type EmailSendResult =
  | { ok: true; provider: string; messageId: string | null }
  | { ok: false; error: string };

export type EmailConfig = {
  provider: string;
  apiKey: string;
  from: string;
  notifyTo: string[];
  ackEnabled: boolean;
};

/** Resolve transport configuration strictly from environment variables. */
export function getEmailConfig(): EmailConfig {
  return {
    provider: process.env.EMAIL_PROVIDER?.trim() || "",
    apiKey: process.env.RESEND_API_KEY?.trim() || "",
    from: process.env.EMAIL_FROM?.trim() || "",
    notifyTo: (process.env.EMAIL_NOTIFY_TO ?? "")
      .split(",")
      .map((addr) => addr.trim())
      .filter(Boolean),
    ackEnabled: (process.env.EMAIL_ACK_ENABLED ?? "true") !== "false",
  };
}

/**
 * Whether an outbound provider is fully configured. A provider is only
 * considered configured when the transport type and its credentials and the
 * sender identity are all present. An incomplete or absent configuration is
 * reported as "not configured" — never silently "sent".
 */
export function isEmailConfigured(): boolean {
  const config = getEmailConfig();
  return config.provider === "resend" && Boolean(config.apiKey) && Boolean(config.from);
}

async function sendViaResend(
  message: EmailMessage,
  config: EmailConfig,
): Promise<EmailSendResult> {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      await response.text().catch(() => "");
      return { ok: false, error: `provider rejected the request (${response.status})` };
    }

    const body = await response.json().catch(() => null);
    const messageId = body && typeof body.id === "string" ? body.id : null;
    return { ok: true, provider: "resend", messageId };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "delivery attempt threw an exception",
    };
  }
}

/**
 * Send a single email message. Returns a structured result; never throws.
 * When no provider is configured this immediately resolves to
 * `{ ok: false, error: "email not configured" }` — it does not pretend to send.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailSendResult> {
  if (!isEmailConfigured()) {
    return { ok: false, error: "email not configured" };
  }
  const config = getEmailConfig();
  return sendViaResend(message, config);
}

export type FirmNotificationAttempt = {
  to: string;
  ok: boolean;
  error?: string;
};

export type AcknowledgementAttempt = {
  to: string;
  ok: boolean;
  error?: string;
} | null;

/**
 * Result of the post-creation notification pass. Used by the caller for honest
 * reporting and structured logging only — it never affects whether the enquiry
 * itself was persisted.
 */
export type EnquiryNotificationResult = {
  configured: boolean;
  firmAttempts: FirmNotificationAttempt[];
  acknowledgement: AcknowledgementAttempt;
  /** True when every configured recipient was confirmed sent. */
  allSent: boolean;
  /** True when at least one configured attempt failed. */
  anyFailed: boolean;
};