"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { requestPasswordResetAction } from "../actions/auth-actions";
import { FORGOT_PASSWORD_GENERIC_MESSAGE } from "../constants/password-reset";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const res = await requestPasswordResetAction({ email: email.trim() });
      if (res.success) {
        setSent(true);
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  return (
    <div className="w-full max-w-md rounded-3xl bg-zinc-900/90 border border-zinc-800 p-6 sm:p-8 text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold text-zinc-50 tracking-tight">
          Esqueceu a senha?
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Informe seu e-mail e enviaremos um link para criar uma nova senha
        </p>
      </div>

      {sent ? (
        <div className="rounded-xl bg-emerald-950/70 border border-emerald-800 p-3 text-xs text-emerald-200">
          {FORGOT_PASSWORD_GENERIC_MESSAGE}
        </div>
      ) : (
        <>
          {errorMessage && (
            <div className="mb-4 rounded-xl bg-red-950/70 border border-red-800 p-3 text-xs text-red-200">
              {errorMessage}
            </div>
          )}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                E-mail
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu.email@exemplo.com"
                className="w-full rounded-xl bg-zinc-800/80 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 border border-zinc-700/60 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="mt-2 w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? "Enviando..." : "Enviar link"}
            </button>
          </form>
        </>
      )}

      <div className="mt-6 border-t border-zinc-800 pt-4 text-center text-xs text-zinc-400">
        <Link
          href="/login"
          className="font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
        >
          Voltar para o login
        </Link>
      </div>
    </div>
  );
}
