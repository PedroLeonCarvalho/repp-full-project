"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type OpenViewer = { url: string; title: string };

type SheetMusicViewerContext = {
  openSheetMusic: (url: string, title: string) => void;
};

const Context = createContext<SheetMusicViewerContext | null>(null);

/**
 * Shows sheet music PDFs inside the app instead of navigating to them.
 * Navigating (or opening a link in the installed PWA window) replaces the app view,
 * so closing the PDF or pressing back would leave the app. Here the viewer is an
 * overlay: closing it, the close button, Esc, and the Android/browser back gesture
 * all return to the view the user was on.
 */
export function SheetMusicViewerProvider({ children }: { children: ReactNode }) {
  const [viewer, setViewer] = useState<OpenViewer | null>(null);

  const openSheetMusic = useCallback((url: string, title: string) => {
    // A history entry lets the back gesture close the overlay instead of leaving the app.
    // Spread the existing state so the Next.js router keeps its own bookkeeping.
    window.history.pushState({ ...window.history.state, repPdfViewer: true }, "");
    setViewer({ url, title });
  }, []);

  // Close from the close button or Esc: pop our history entry, which closes the
  // overlay through the popstate listener below.
  const requestClose = useCallback(() => {
    if (window.history.state?.repPdfViewer) {
      window.history.back();
    } else {
      setViewer(null);
    }
  }, []);

  useEffect(() => {
    if (!viewer) return;

    // Back gesture or browser back: the history entry is already gone, so only close.
    const onPop = () => setViewer(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };

    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [viewer, requestClose]);

  const value = useMemo(() => ({ openSheetMusic }), [openSheetMusic]);

  return (
    <Context.Provider value={value}>
      {children}
      {viewer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={viewer.title}
          className="fixed inset-0 z-[70] flex flex-col bg-zinc-950 text-zinc-100"
        >
          <div className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
            <p className="min-w-0 truncate text-sm font-semibold">{viewer.title}</p>
            <button
              type="button"
              onClick={requestClose}
              className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 cursor-pointer"
            >
              Fechar ✕
            </button>
          </div>
          <iframe
            key={viewer.url}
            src={viewer.url}
            title={viewer.title}
            className="min-h-0 w-full flex-1 border-0 bg-zinc-800"
          />
        </div>
      )}
    </Context.Provider>
  );
}

export function useSheetMusicViewer(): SheetMusicViewerContext {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useSheetMusicViewer must be used inside SheetMusicViewerProvider");
  }
  return context;
}
