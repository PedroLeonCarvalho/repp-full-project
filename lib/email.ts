export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends transactional email through Resend (REST API, no SDK dependency).
 *
 * Required env: RESEND_API_KEY, EMAIL_FROM.
 * Without them, outside production the message is logged to the console so
 * flows can be exercised locally. In production, missing config is an error.
 */
export async function sendEmail({ to, subject, html, text }: SendEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email:dev] to=${to} subject="${subject}"\n${text}`);
      return;
    }
    throw new Error("E-mail não configurado (RESEND_API_KEY / EMAIL_FROM).");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    // Resend explains rejections in the body (e.g. unverified domain, restricted key).
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Falha ao enviar e-mail (HTTP ${response.status}): ${detail.slice(0, 500)}`
    );
  }
}
