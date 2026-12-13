"use client";

import { useEffect, useState } from "react";
import { cachePdfs, countCachedPdfs } from "@/lib/offline/pdf-cache";

interface OfflinePdfsButtonProps {
  /** Sheet music URLs of the setlist; duplicates and empty values are ignored. */
  pdfUrls: (string | null | undefined)[];
}

export function OfflinePdfsButton({ pdfUrls }: OfflinePdfsButtonProps) {
  const urls = [...new Set(pdfUrls.filter((url): url is string => Boolean(url)))];
  const key = urls.join("|");
  const [cached, setCached] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void countCachedPdfs(key ? key.split("|") : []).then((n) => {
      if (!cancelled) setCached(n);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (urls.length === 0) return null;

  const allCached = cached >= urls.length;
  const isBusy = progress !== null;

  const handleClick = async () => {
    setProgress(0);
    setFailed(0);
    const failures = await cachePdfs(urls, setProgress);
    setFailed(failures);
    setCached(await countCachedPdfs(urls));
    setProgress(null);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isBusy}
      className="rounded-xl bg-zinc-800 border border-zinc-700/80 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white hover:bg-zinc-700 transition-all active:scale-95 cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
      title="Baixar as partituras deste setlist para usar sem internet"
    >
      <span>{allCached && !isBusy ? "✅" : "⬇️"}</span>
      <span className="hidden xs:inline">
        {isBusy
          ? `Baixando ${progress}/${urls.length}...`
          : failed > 0
          ? `${failed} falhou — tentar de novo`
          : allCached
          ? "Disponível offline"
          : `Disponibilizar offline (${cached}/${urls.length})`}
      </span>
    </button>
  );
}
