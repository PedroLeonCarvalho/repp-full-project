import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

// The raw token is in the query string; don't leak it via the Referer header.
export const metadata: Metadata = {
  title: "Nova senha | REPP",
  description: "Defina uma nova senha para sua conta REPP.",
  referrer: "no-referrer",
};

interface PageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function ResetPasswordPage({ searchParams }: PageProps) {
  const { token } = await searchParams;
  const rawToken = typeof token === "string" && token.length > 0 ? token : null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 px-4 py-8">
      <ResetPasswordForm token={rawToken} />
    </div>
  );
}
