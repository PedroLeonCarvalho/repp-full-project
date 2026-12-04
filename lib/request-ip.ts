import { headers } from "next/headers";

/**
 * Best-effort client IP for rate limiting. Behind a trusted proxy (Vercel),
 * the first x-forwarded-for entry is the client. Per-account limits are the
 * primary guard; this is only a coarse secondary limit.
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return h.get("x-real-ip") ?? "unknown";
}
