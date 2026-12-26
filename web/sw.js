// Keeps the app itself in the browser, so it starts fast and works without internet.
// It never touches training data: requests to other addresses go straight through.

const FILES = {/*FILES*/};
const CACHE = "vo2ss";
const key = (name) => new URL(`${name}?v=${FILES[name]}`, registration.scope).href;

async function install() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    Object.keys(FILES).map(async (name) => {
      if (await cache.match(key(name))) return; // did not change since the last version
      const answer = await fetch(new URL(name, registration.scope), { cache: "no-cache" });
      if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
      await cache.put(key(name), answer);
    }),
  );
}

async function clean() {
  const cache = await caches.open(CACHE);
  const used = new Set(Object.keys(FILES).map(key));
  for (const { url } of await cache.keys()) if (!used.has(url)) await cache.delete(url);
  await clients.claim();
}

addEventListener("install", (event) => event.waitUntil(install()));
addEventListener("activate", (event) => event.waitUntil(clean()));
addEventListener("message", (event) => event.data === "now" && skipWaiting());

addEventListener("fetch", (event) => {
  const url = event.request.url.split(/[?#]/)[0];
  if (event.request.method !== "GET" || !url.startsWith(registration.scope)) return;
  const name = url.slice(registration.scope.length) || "index.html";
  if (!Object.hasOwn(FILES, name)) return;
  event.respondWith(caches.match(key(name)).then((found) => found ?? fetch(event.request)));
});
