const CACHE = "sepatukita-v3";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  // Bersihkan SEMUA cache versi lama agar perangkat tidak terjebak versi aplikasi usang.
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // Navigasi halaman: selalu versi terbaru dari server (revalidasi paksa).
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request, { cache: "no-cache" }).catch(() => caches.match(e.request))
    );
    return;
  }
  // API/lintas-origin (Supabase, CDN): jangan disentuh service worker sama sekali.
  if (url.origin !== self.location.origin) return;
  // Aset statis satu-origin: network-first, simpan sebagai cadangan offline (bukan index.html).
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok && !url.pathname.endsWith("index.html") && !url.pathname.endsWith("/")) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
