// Keeps the app opening fast and working with no signal. It asks the network first (skipping the browser cache) so updates
// show up, and falls back to the saved copy when the network fails or takes more than a few seconds.
const CACHE = "home-base-v26";
const SHELL = ["./", "index.html", "styles.css", "app.js", "quick.js", "supabase.js", "qrcode.js", "labels.html", "config.js", "manifest.json", "icon-192.png",
  "everyday/", "everyday/config.js", "everyday/manifest.json", "everyday/questions.html"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const saved = await caches.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: "no-cache" }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    });
    if (!saved) return fresh;
    // A weak signal can hang for a long time, so don't wait on it for more than three seconds.
    return Promise.race([fresh, new Promise(done => setTimeout(() => done(saved), 3000))]).catch(() => saved);
  })());
});
