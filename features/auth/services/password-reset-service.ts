import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/schema/customers";
import { passwordResetTokens } from "@/db/schema/password-reset-tokens";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
} from "../schemas/password-reset-schema";
import { AuthServiceError, hashPassword } from "./auth-service";

export const RESET_TOKEN_TTL_MS = 20 * 60 * 1000; // 20 minutes (spec: 15–30)

const WINDOW_SECONDS = 15 * 60;
const FORGOT_LIMIT_PER_IP = 10;
const FORGOT_LIMIT_PER_EMAIL = 3;
const RESET_LIMIT_PER_IP = 10;

export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function getAppUrl(): string {
  const url = process.env.APP_URL;
  if (url) return url.replace(/\/$/, "");
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new Error("APP_URL não configurado.");
}

/**
 * Does the work for a forgot-password request. Callers must not expose its
 * outcome: whether the email exists, was rate limited, or failed to send.
 */
export async function sendPasswordResetForEmail(
  email: string,
  clientIp: string
): Promise<void> {
  const [ipAllowed, emailAllowed] = await Promise.all([
    consumeRateLimit(`pwreset:forgot:ip:${clientIp}`, FORGOT_LIMIT_PER_IP, WINDOW_SECONDS),
    consumeRateLimit(`pwreset:forgot:email:${email}`, FORGOT_LIMIT_PER_EMAIL, WINDOW_SECONDS),
  ]);
  if (!ipAllowed || !emailAllowed) return;

  const [customer] = await db
    .select({
      id: customers.id,
      email: customers.email,
      stageName: customers.stageName,
    })
    .from(customers)
    .where(eq(customers.email, email))
    .limit(1);

  if (!customer) return;

  // Invalidate earlier unused links so only the most recent one works.
  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(passwordResetTokens.customerId, customer.id),
        isNull(passwordResetTokens.usedAt)
      )
    );

  const rawToken = generateResetToken();
  await db.insert(passwordResetTokens).values({
    customerId: customer.id,
    tokenHash: hashResetToken(rawToken),
    expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
  });

  const link = `${getAppUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const minutes = RESET_TOKEN_TTL_MS / 60_000;

  await sendEmail({
    to: customer.email,
    subject: "Redefinição de senha — REPP",
    text:
      `Olá, ${customer.stageName}!\n\n` +
      `Recebemos um pedido para redefinir sua senha do REPP.\n` +
      `Acesse o link abaixo (válido por ${minutes} minutos e de uso único):\n\n` +
      `${link}\n\n` +
      `Se você não fez este pedido, pode ignorar este e-mail.`,
    html:
      `<p>Olá, ${escapeHtml(customer.stageName)}!</p>` +
      `<p>Recebemos um pedido para redefinir sua senha do REPP.</p>` +
      `<p><a href="${escapeHtml(link)}">Redefinir minha senha</a></p>` +
      `<p>O link é válido por ${minutes} minutos e pode ser usado apenas uma vez.</p>` +
      `<p>Se você não fez este pedido, pode ignorar este e-mail.</p>`,
  });
}

export function parseForgotPasswordInput(input: ForgotPasswordInput) {
  return forgotPasswordSchema.parse(input);
}

/**
 * Consumes a reset token and sets a new password. Revokes all existing
 * sessions for the account.
 */
export async function resetPassword(
  input: ResetPasswordInput,
  clientIp: string
): Promise<void> {
  const validated = resetPasswordSchema.parse(input);

  const allowed = await consumeRateLimit(
    `pwreset:submit:ip:${clientIp}`,
    RESET_LIMIT_PER_IP,
    WINDOW_SECONDS
  );
  if (!allowed) {
    throw new AuthServiceError(
      "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
      "RATE_LIMITED"
    );
  }

  const passwordHash = await hashPassword(validated.password);
  const now = new Date();

  // Atomically consume the token. Only one request can win a given token,
  // and expired or already-used tokens match nothing.
  const [consumed] = await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetTokens.tokenHash, hashResetToken(validated.token)),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now)
      )
    )
    .returning({ customerId: passwordResetTokens.customerId });

  if (!consumed) {
    throw new AuthServiceError(
      "Este link é inválido ou expirou. Solicite um novo link de redefinição.",
      "INVALID_RESET_TOKEN"
    );
  }

  // Changing the password and bumping sessionVersion revokes every existing
  // session cookie for this account.
  await db
    .update(customers)
    .set({
      passwordHash,
      sessionVersion: sql`${customers.sessionVersion} + 1`,
    })
    .where(eq(customers.id, consumed.customerId));

  await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetTokens.customerId, consumed.customerId),
        isNull(passwordResetTokens.usedAt)
      )
    );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
