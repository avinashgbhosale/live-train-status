const CACHE = "page-v1";
const MAX_FILES = 80;
const LATIN_FONTS = /\/assets\/[\w-]+-latin-\d+-normal[\w-]+\.woff2/g;

async function saveShell(response) {
  const cache = await caches.open(CACHE);
  await cache.put("/", response);
}

/** Build files have a hash in their name, so a saved copy is never out of date. */
async function assetFile(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    const files = (await cache.keys()).filter(({ url }) => url.includes("/assets/"));
    await Promise.all(files.slice(0, -MAX_FILES).map((file) => cache.delete(file)));
  }
  return response;
}

async function page(event) {
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(saveShell(response.clone()));
    return response;
  } catch (error) {
    const saved = await caches.match("/");
    if (saved) return saved;
    throw error;
  }
}

async function install() {
  const response = await fetch("/", { cache: "reload" });
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  const files = [...new Set(html.match(/\/assets\/[^"]+/g))];
  await cache.addAll(files);
  const styles = await cache.match(files.find((file) => file.endsWith(".css")));
  await cache.addAll((await styles.text()).match(LATIN_FONTS));
  await saveShell(response);
  await self.skipWaiting();
}

async function activate() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
  await self.clients.claim();
}

async function openPage(url) {
  const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return open ? open.focus() : self.clients.openWindow(url);
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));

// Train data is never saved here, because an old position would look like a live one.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin || pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") event.respondWith(page(event));
  else if (pathname.startsWith("/assets/")) event.respondWith(assetFile(request));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openPage(event.notification.data?.url ?? "/"));
});
