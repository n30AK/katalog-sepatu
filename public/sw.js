// Service worker lama (SEPATUKITA) dimatikan PERMANEN.
// Tugas file ini sekarang hanya: menghapus semua cache lama, melepas kendali
// atas halaman, mendaftarkan dirinya keluar (unregister), dan memuat ulang
// tab yang terbuka agar pengguna selalu melihat versi aplikasi terbaru dari server.
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (err) {}
    try { await self.registration.unregister(); } catch (err) {}
    try {
      const clients = await self.clients.matchAll({ type: "window" });
      clients.forEach((c) => { try { c.navigate(c.url); } catch (err) {} });
    } catch (err) {}
  })());
});
self.addEventListener("fetch", () => {});
