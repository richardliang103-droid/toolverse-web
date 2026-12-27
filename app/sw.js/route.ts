export const dynamic = "force-dynamic";

const commit = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "local";
const cacheName = `toolverse-${commit.slice(0, 12)}-v2`;

export function GET() {
  const script = `/* Generated for ${cacheName}: do not cache this response. */
const CACHE = ${JSON.stringify(cacheName)};
const OFFLINE_PAGE = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE_PAGE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("toolverse-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/")
    || /\\.(png|svg|ico|webmanifest|woff2?)$/.test(url.pathname);
}

// A cache quota error must never turn a successful fetch into an offline page.
async function cached(key) {
  try { return await caches.match(key, { cacheName: CACHE }); }
  catch { return undefined; }
}

async function network(event, cacheable) {
  const response = await fetch(event.request);
  if (cacheable && response.status === 200 && !response.redirected &&
      !response.headers.get("cache-control")?.toLowerCase().includes("no-store")) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {}));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Do not persist invitation, pairing, or handoff URLs as Cache Storage keys.
    const cacheable = !url.search;
    const isolated = url.pathname.startsWith("/tools/event-lottery") ||
      (url.pathname === "/tools/live-quiz" && !cacheable);
    event.respondWith((async () => {
      try {
        return await network(event, cacheable);
      } catch {
        const saved = cacheable && await cached(request);
        if (saved) return saved;
        if (isolated) {
          return new Response('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>目前無法連線</title><h1>目前無法連線</h1><p>請確認網路後重新整理此頁。</p></html>', {
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
          });
        }
        return (await cached(OFFLINE_PAGE)) ?? Response.error();
      }
    })());
    return;
  }

  if (isStaticAsset(url) && !request.headers.has("range")) {
    event.respondWith((async () => (await cached(request)) ?? network(event, true))());
  }
});`;

  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Service-Worker-Allowed": "/",
    },
  });
}
