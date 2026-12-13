// Page-side access to the persistent PDF cache that /sw.js also reads from.
const PDF_CACHE = "repp-pdfs";

export async function countCachedPdfs(urls: string[]): Promise<number> {
  if (!("caches" in window)) return 0;
  const cache = await caches.open(PDF_CACHE);
  const hits = await Promise.all(urls.map((url) => cache.match(url)));
  return hits.filter(Boolean).length;
}

/** Downloads every PDF that is not cached yet. Returns how many failed. */
export async function cachePdfs(
  urls: string[],
  onProgress?: (done: number) => void
): Promise<number> {
  const cache = await caches.open(PDF_CACHE);
  let done = 0;
  let failed = 0;
  for (const url of urls) {
    try {
      if (!(await cache.match(url))) {
        const response = await fetch(url);
        const isPdf = (response.headers.get("Content-Type") || "").startsWith("application/pdf");
        if (response.status !== 200 || !isPdf) throw new Error("bad response");
        await cache.put(url, response);
      }
    } catch {
      failed++;
    }
    onProgress?.(++done);
  }
  return failed;
}
