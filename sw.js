const CACHE = "salary-app-v17";
const FILES = [
  "./",
  "./index.html",
  "./styles.css?v=17",
  "./app.js?v=14",
  "./manifest.json?v=17",
  "./icons/icon-192.png?v=17",
  "./icons/icon-512.png?v=17",
  "./icons/mascot.png?v=16"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith("salary-app-") && key !== CACHE)
      .map((key) => caches.delete(key))
  )));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("./index.html")));
    return;
  }

  event.respondWith(caches.match(event.request).then((response) => response || fetch(event.request)));
});
