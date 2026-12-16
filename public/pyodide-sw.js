/*
 * InkLab Pyodide Offline Service Worker
 * -------------------------------------
 * Caches the versioned Pyodide CDN runtime (pyodide.mjs, pyodide.asm.wasm,
 * python stdlib zip, etc.) in Cache Storage after the first load so repeat
 * visits boot Python from local cache — including offline — without a CDN
 * round trip.
 *
 * Safety properties:
 * - Cache name is versioned by Pyodide release + SW cache version; activating
 *   a new version deletes older `inklab-pyodide-*` caches.
 * - Only GET requests under the pinned Pyodide CDN release directory are
 *   intercepted. App navigations, APIs, fonts and other CDNs are untouched.
 * - Cache-first with network fallback. A failed or updated CDN fetch is never
 *   written as a broken 200 response; if offline with no cached copy we return
 *   a clean 503 so the Python lab can fall back to its local JS tracer instead
 *   of hanging.
 * - Clearing site data removes Cache Storage, restoring normal first-load
 *   network behavior with no extra state.
 * - The worker does not touch app messaging; `pyodide.worker.ts` still posts
 *   `{ type: "ready" }` exactly once per boot.
 */
const PYODIDE_RELEASE = "v0.27.4";
const PYODIDE_CACHE_VERSION = "v1";
const PYODIDE_CACHE_NAME = `inklab-pyodide-${PYODIDE_RELEASE}-${PYODIDE_CACHE_VERSION}`;
const PYODIDE_CACHE_PREFIX = "inklab-pyodide-";
const PYODIDE_CDN_ORIGIN = "https://cdn.jsdelivr.net";
const PYODIDE_CDN_PATH_PREFIX = `/pyodide/${PYODIDE_RELEASE}/full/`;
const MAX_CACHED_RESPONSES = 160;

self.addEventListener("install", () => {
  // Do not pre-cache the ~10 MB runtime during install; the Python worker
  // requests assets on first use and the fetch handler caches them then.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith(PYODIDE_CACHE_PREFIX) && key !== PYODIDE_CACHE_NAME)
            .map((key) => caches.delete(key)),
        );
      } catch {
        // Cache Storage unavailable (private mode); continue activating.
      }
      try {
        await self.clients.claim();
      } catch {
        // ignore
      }
    })(),
  );
});

function isPyodideCdnRequest(request) {
  if (!request || request.method !== "GET") return false;
  try {
    const url = new URL(request.url);
    return url.origin === PYODIDE_CDN_ORIGIN && url.pathname.startsWith(PYODIDE_CDN_PATH_PREFIX);
  } catch {
    return false;
  }
}

async function trimCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHED_RESPONSES) return;
    const overflow = keys.length - MAX_CACHED_RESPONSES;
    await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)));
  } catch {
    // Trimming is best-effort only.
  }
}

async function cacheFirstWithNetworkFallback(request) {
  let cache = null;
  try {
    cache = await caches.open(PYODIDE_CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
  } catch {
    // Cache read failed; fall through to network.
  }

  try {
    const response = await fetch(request);
    if (response && response.ok && response.status === 200 && cache) {
      try {
        await cache.put(request, response.clone());
        void trimCache(cache);
      } catch {
        // Quota exceeded / opaque response: still return the network response.
      }
    }
    return response;
  } catch {
    return new Response(
      JSON.stringify({ error: "Pyodide CDN asset is unavailable offline and is not cached yet." }),
      {
        status: 503,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      },
    );
  }
}

self.addEventListener("fetch", (event) => {
  if (!isPyodideCdnRequest(event.request)) return;
  event.respondWith(cacheFirstWithNetworkFallback(event.request));
});
