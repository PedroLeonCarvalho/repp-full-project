"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { resetPasswordAction } from "../actions/auth-actions";

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (password !== confirm) {
      setErrorMessage("As senhas não coincidem.");
      return;
    }
    if (!token) {
      setErrorMessage("Link de redefinição inválido.");
      return;
    }

    startTransition(async () => {
      const res = await resetPasswordAction({ token, password });
      if (res.success) {
        setDone(true);
      } else {
        setErrorMessage(res.error);
      }
    });
  };

  const inputClass =
    "w-full rounded-xl bg-zinc-800/80 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 border border-zinc-700/60 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all";

  return (
    <div className="w-full max-w-md rounded-3xl bg-zinc-900/90 border border-zinc-800 p-6 sm:p-8 text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold text-zinc-50 tracking-tight">
          Nova senha
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Escolha uma nova senha para sua conta
        </p>
      </div>

      {done ? (
        <div className="rounded-xl bg-emerald-950/70 border border-emerald-800 p-3 text-xs text-emerald-200">
          Senha redefinida com sucesso. Faça login com a nova senha.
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
                Nova senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Confirmar nova senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="mt-2 w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? "Salvando..." : "Redefinir senha"}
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
