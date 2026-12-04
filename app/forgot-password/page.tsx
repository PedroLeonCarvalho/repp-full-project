import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Esqueceu a senha? | REPP",
  description: "Solicite um link para redefinir sua senha do REPP.",
};

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 px-4 py-8">
      <ForgotPasswordForm />
    </div>
  );
}
