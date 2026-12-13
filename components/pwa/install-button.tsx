"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const subscribeNever = () => () => {};

function useIsStandalone() {
  return useSyncExternalStore(
    subscribeNever,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => true // hidden during SSR, so desktop users never see a flash
  );
}

function useIsIos() {
  return useSyncExternalStore(
    subscribeNever,
    () =>
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    () => false
  );
}

/**
 * Header button. Shown only when the browser offers installation (Chromium) or on iOS,
 * where it explains the manual "Add to Home Screen" steps. Never shown once installed.
 */
export function InstallButton() {
  const isStandalone = useIsStandalone();
  const isIos = useIsIos();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (isStandalone || (!installEvent && !isIos)) return null;

  const handleClick = async () => {
    if (installEvent) {
      await installEvent.prompt();
      await installEvent.userChoice;
      setInstallEvent(null);
    } else {
      setShowIosHelp((open) => !open);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/25 transition-colors cursor-pointer"
      >
        Instalar app
      </button>
      {showIosHelp && (
        <div
          role="dialog"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-zinc-700 bg-zinc-900 p-3 text-xs leading-relaxed text-zinc-300 shadow-2xl"
        >
          No Safari, toque em <strong>Compartilhar</strong> (⎋) e depois em{" "}
          <strong>Adicionar à Tela de Início</strong>.
          <button
            type="button"
            onClick={() => setShowIosHelp(false)}
            className="mt-2 block font-semibold text-emerald-400 cursor-pointer"
          >
            Entendi
          </button>
        </div>
      )}
    </div>
  );
}
