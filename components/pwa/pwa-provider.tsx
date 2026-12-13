"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { clearSnapshots } from "@/lib/offline/snapshot-store";

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useIsOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );
}

/**
 * Registers the service worker, announces updates, and shows an offline banner.
 * Renders nothing in development, where a service worker would hide code changes.
 */
export function PwaProvider() {
  const pathname = usePathname();
  const isOnline = useIsOnline();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let reloading = false;
    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    async function register() {
      const registration = await navigator.serviceWorker.register(`/sw.js?v=${BUILD_ID}`, {
        scope: "/",
        updateViaCache: "none",
      });

      const watch = (worker: ServiceWorker | null) => {
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            setWaitingWorker(worker);
          }
        });
      };
      if (registration.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(registration.waiting);
      }
      registration.addEventListener("updatefound", () => watch(registration.installing));

      // Resources loaded before the worker took control are not in its cache yet.
      const ready = await navigator.serviceWorker.ready;
      const urls = performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((name) => new URL(name).pathname.startsWith("/_next/static/"));
      if (window.location.pathname === "/") urls.push("/");
      ready.active?.postMessage({ type: "CACHE_URLS", urls });
    }

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    void register().catch(() => undefined);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  // Reaching the login page means nobody is signed in: drop the previous user's offline data.
  useEffect(() => {
    if (pathname !== "/login") return;
    void clearSnapshots();
    void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: "CLEAR_USER_DATA" }));
  }, [pathname]);

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-0 z-[60] bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-zinc-950 pb-[calc(0.375rem+env(safe-area-inset-bottom))]"
        >
          Sem conexão — exibindo dados salvos neste aparelho
        </div>
      )}
      {waitingWorker && (
        <div
          role="status"
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 right-4 z-[60] mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-emerald-700/80 bg-emerald-950/95 p-3 text-xs font-semibold text-emerald-200 shadow-2xl"
        >
          <span>Nova versão disponível.</span>
          <button
            type="button"
            onClick={() => waitingWorker.postMessage({ type: "SKIP_WAITING" })}
            className="rounded-xl bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950 cursor-pointer"
          >
            Atualizar
          </button>
        </div>
      )}
    </>
  );
}
