/*
 * REPP service worker.
 *
 * Registered as /sw.js?v=<BUILD_ID>. A new deployment changes the URL, so the browser
 * installs the new worker; `activate` then deletes every cache of older versions.
 *
 * Strategies:
 *  - /_next/static/*, /icons/*  -> cache-first (content-hashed, immutable)
 *  - /api/sheet-music/<uuid>    -> cache-first, in a persistent PDF cache (a replaced PDF gets a new id)
 *  - navigations                -> network-first; last good "/" page is kept for offline launch
 *  - everything else (Server Actions, other APIs, auth) -> never touched
 */
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const SHELL_CACHE = `repp-shell-${VERSION}`;
const PDF_CACHE = "repp-pdfs"; // not versioned: PDFs are immutable by id
const MAX_PDFS = 150;
const OFFLINE_URL = "/offline";
const PDF_PATH = /^\/api\/sheet-music\/[0-9a-f-]{36}$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"]))
  );
  // A first install activates immediately; updates wait for the user (see SKIP_WAITING).
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name !== SHELL_CACHE && name !== PDF_CACHE)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (data.type === "CACHE_URLS" && Array.isArray(data.urls)) {
    // The page lists static assets it already loaded before the worker took control.
    event.waitUntil(cacheShellUrls(data.urls));
  } else if (data.type === "CLEAR_USER_DATA") {
    // Logout/login: drop the cached authenticated page and downloaded PDFs.
    event.waitUntil(Promise.all([caches.delete(PDF_CACHE), clearPages()]));
  }
});

async function cacheShellUrls(urls) {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(
    urls
      .filter((url) => isShellAsset(new URL(url, self.location.origin)))
      .map((url) => cache.add(url).catch(() => undefined))
  );
}

async function clearPages() {
  const cache = await caches.open(SHELL_CACHE);
  await cache.delete("/");
}

function isShellAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"))
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (PDF_PATH.test(url.pathname)) {
    event.respondWith(pdfStrategy(request));
  } else if (isShellAsset(url)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE));
  } else if (request.mode === "navigate") {
    event.respondWith(navigationStrategy(request, url));
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function pdfStrategy(request) {
  const cache = await caches.open(PDF_CACHE);
  // Ignore Range headers: the cached entry is the whole (immutable) file.
  const hit = await cache.match(request.url);
  if (hit) return hit;
  const response = await fetch(request);
  const isPdf = (response.headers.get("Content-Type") || "").startsWith("application/pdf");
  if (response.status === 200 && isPdf) {
    await cache.put(request.url, response.clone());
    await trimCache(cache, MAX_PDFS);
  }
  return response;
}

async function trimCache(cache, max) {
  const keys = await cache.keys();
  // keys() is in insertion order, so the oldest entries go first.
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)));
}

async function navigationStrategy(request, url) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    // Only keep the real home page: not redirects to /login, not errors.
    if (url.pathname === "/" && response.ok && !response.redirected) {
      cache.put("/", response.clone());
    }
    return response;
  } catch {
    const cached = url.pathname === "/" ? await cache.match("/") : undefined;
    return cached || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}
