import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const SW_SOURCE = fs.readFileSync(path.join(ROOT, "public", "pyodide-sw.js"), "utf-8");
const CACHE_NAME = "inklab-pyodide-v0.27.4-v1";

class FakeResponse {
  body: string;
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  constructor(body = "", init: { status?: number; headers?: Record<string, string> } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.ok = this.status >= 200 && this.status < 300;
    this.headers = init.headers ?? {};
  }
  clone() {
    return new FakeResponse(this.body, { status: this.status, headers: { ...this.headers } });
  }
}

class FakeCache {
  store = new Map<string, FakeResponse>();
  async match(request: { url: string }) {
    return this.store.get(request.url);
  }
  async put(request: { url: string }, response: FakeResponse) {
    this.store.set(request.url, response);
  }
  async keys() {
    return Array.from(this.store.keys());
  }
  async delete(key: string | { url: string }) {
    return this.store.delete(typeof key === "string" ? key : key.url);
  }
}

function loadWorker(options: { fetchImpl?: (request: { url: string }) => Promise<FakeResponse>; cacheOpenFails?: boolean } = {}) {
  const handlers = new Map<string, (event: Record<string, unknown>) => void>();
  const cacheStores = new Map<string, FakeCache>();
  const fetchCalls: string[] = [];
  let skipWaitingCalls = 0;
  let claimCalls = 0;
  const self = {
    addEventListener(type: string, handler: (event: Record<string, unknown>) => void) {
      handlers.set(type, handler);
    },
    skipWaiting() {
      skipWaitingCalls += 1;
    },
    clients: {
      async claim() {
        claimCalls += 1;
      },
    },
  };
  const caches = {
    async open(name: string) {
      if (options.cacheOpenFails) throw new Error("cache storage unavailable");
      if (!cacheStores.has(name)) cacheStores.set(name, new FakeCache());
      return cacheStores.get(name)!;
    },
    async keys() {
      return Array.from(cacheStores.keys());
    },
    async delete(name: string) {
      return cacheStores.delete(name);
    },
  };
  const fetchImpl =
    options.fetchImpl ??
    (async (request: { url: string }) => new FakeResponse(`network:${request.url}`));
  const context = vm.createContext({
    self,
    caches,
    fetch: async (request: { url: string }) => {
      fetchCalls.push(request.url);
      return fetchImpl(request);
    },
    Response: FakeResponse,
    URL,
    Promise,
    JSON,
    console,
  });
  vm.runInContext(SW_SOURCE, context);

  return {
    handlers,
    cacheStores,
    fetchCalls,
    get skipWaitingCalls() {
      return skipWaitingCalls;
    },
    get claimCalls() {
      return claimCalls;
    },
  };
}

async function dispatchFetch(worker: ReturnType<typeof loadWorker>, request: { method: string; url: string }) {
  let responded = false;
  let responsePromise: Promise<FakeResponse> | undefined;
  worker.handlers.get("fetch")!({
    request,
    respondWith(promise: Promise<FakeResponse>) {
      responded = true;
      responsePromise = promise;
    },
  });
  if (!responded) return { responded: false as const };
  return { responded: true as const, response: await responsePromise! };
}

async function runActivate(worker: ReturnType<typeof loadWorker>) {
  let waitPromise: Promise<unknown> | undefined;
  worker.handlers.get("activate")!({
    waitUntil(promise: Promise<unknown>) {
      waitPromise = promise;
    },
  });
  await waitPromise;
}

describe("Pyodide offline Service Worker source contract", () => {
  it("is versioned, scoped to the pinned Pyodide CDN release, and registered by main.tsx", () => {
    expect(SW_SOURCE).toContain('const PYODIDE_RELEASE = "v0.27.4";');
    expect(SW_SOURCE).toContain('const PYODIDE_CACHE_VERSION = "v1";');
    expect(SW_SOURCE).toContain(`const PYODIDE_CACHE_NAME = \`inklab-pyodide-\${PYODIDE_RELEASE}-\${PYODIDE_CACHE_VERSION}\`;`);
    expect(SW_SOURCE).toContain("const MAX_CACHED_RESPONSES = 160;");
    const mainSource = fs.readFileSync(path.join(ROOT, "src", "main.tsx"), "utf-8");
    expect(mainSource).toContain("'serviceWorker' in navigator");
    expect(mainSource).toContain("navigator.serviceWorker.register('/pyodide-sw.js')");
    expect(mainSource).toContain("window.addEventListener('load'");
  });
});

describe("Pyodide Service Worker runtime behavior", () => {
  const pyodideUrl = "https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.asm.wasm";
  const secondUrl = "https://cdn.jsdelivr.net/pyodide/v0.27.4/full/python_stdlib.zip";

  it("installs without pre-caching and activates by deleting stale Pyodide caches only", async () => {
    const worker = loadWorker();
    worker.cacheStores.set("inklab-pyodide-v0.27.3-old", new FakeCache());
    worker.cacheStores.set(CACHE_NAME, new FakeCache());
    worker.cacheStores.set("unrelated-app-cache", new FakeCache());
    worker.handlers.get("install")!({ waitUntil() {} });
    expect(worker.skipWaitingCalls).toBe(1);

    await runActivate(worker);
    expect(Array.from(worker.cacheStores.keys()).sort()).toEqual(["inklab-pyodide-v0.27.4-v1", "unrelated-app-cache"]);
    expect(worker.claimCalls).toBe(1);
  });

  it("ignores non-Pyodide, non-GET, and cross-origin requests", async () => {
    const worker = loadWorker();
    const ignored = [
      { method: "POST", url: pyodideUrl },
      { method: "GET", url: "https://cdn.jsdelivr.net/pyodide/v0.27.3/full/pyodide.asm.wasm" },
      { method: "GET", url: "https://example.com/pyodide/v0.27.4/full/pyodide.asm.wasm" },
      { method: "GET", url: "https://cdn.jsdelivr.net/npm/other-package/index.js" },
    ];
    for (const request of ignored) {
      const result = await dispatchFetch(worker, request);
      expect(result.responded, request.url).toBe(false);
    }
    expect(worker.fetchCalls).toEqual([]);
  });

  it("caches successful CDN responses on first fetch and serves repeat requests cache-first", async () => {
    const worker = loadWorker();
    const first = await dispatchFetch(worker, { method: "GET", url: pyodideUrl });
    expect(first.responded).toBe(true);
    if (!first.responded) throw new Error("expected response");
    expect(first.response.status).toBe(200);
    expect(worker.fetchCalls).toEqual([pyodideUrl]);
    const cache = worker.cacheStores.get(CACHE_NAME)!;
    expect(cache.store.get(pyodideUrl)?.body).toBe(`network:${pyodideUrl}`);

    // Even if the network goes offline, the cached asset is served without a fetch.
    const cached = loadWorker({
      fetchImpl: async () => {
        throw new Error("network should not be called");
      },
    });
    cached.cacheStores.set(CACHE_NAME, cache);
    const second = await dispatchFetch(cached, { method: "GET", url: pyodideUrl });
    if (!second.responded) throw new Error("expected response");
    expect(second.response.status).toBe(200);
    expect(second.response.body).toBe(`network:${pyodideUrl}`);
    expect(cached.fetchCalls).toEqual([]);
  });

  it("does not cache failed CDN responses and falls back cleanly when offline and uncached", async () => {
    const failing = loadWorker({ fetchImpl: async () => new FakeResponse("not found", { status: 404 }) });
    const notFound = await dispatchFetch(failing, { method: "GET", url: pyodideUrl });
    if (!notFound.responded) throw new Error("expected response");
    expect(notFound.response.status).toBe(404);
    expect(failing.cacheStores.get(CACHE_NAME)?.store.size ?? 0).toBe(0);

    const offline = loadWorker({
      fetchImpl: async () => {
        throw new Error("offline");
      },
    });
    const fallback = await dispatchFetch(offline, { method: "GET", url: secondUrl });
    if (!fallback.responded) throw new Error("expected response");
    expect(fallback.response.status).toBe(503);
    expect(fallback.response.headers["Content-Type"]).toBe("application/json");
    expect(fallback.response.headers["Cache-Control"]).toBe("no-store");
    expect(fallback.response.body).toContain("unavailable offline");
  });

  it("still returns network responses when Cache Storage is unavailable", async () => {
    const worker = loadWorker({ cacheOpenFails: true });
    const result = await dispatchFetch(worker, { method: "GET", url: pyodideUrl });
    if (!result.responded) throw new Error("expected response");
    expect(result.response.status).toBe(200);
    expect(worker.fetchCalls).toEqual([pyodideUrl]);
    // Activate tolerates cache failures and still claims clients.
    await runActivate(worker);
    expect(worker.claimCalls).toBe(1);
  });

  it("trims the cache down to the 160-entry bound after inserting overflow entries", async () => {
    const worker = loadWorker();
    const cache = new FakeCache();
    for (let i = 0; i < 160; i += 1) {
      cache.store.set(`https://cdn.jsdelivr.net/pyodide/v0.27.4/full/old-${i}.js`, new FakeResponse("old"));
    }
    worker.cacheStores.set(CACHE_NAME, cache);
    const result = await dispatchFetch(worker, { method: "GET", url: secondUrl });
    if (!result.responded) throw new Error("expected response");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cache.store.size).toBe(160);
    expect(cache.store.has(secondUrl)).toBe(true);
    expect(cache.store.has("https://cdn.jsdelivr.net/pyodide/v0.27.4/full/old-0.js")).toBe(false);
  });
});
