/* Basit servis çalışanı: statik varlıkları önbelleğe alır, sayfalar her zaman ağdan gelir
   (ERP verisi güncel olmalı). Çevrimdışıyken kullanıcıya bilgi sayfası gösterilir. */
const ONBELLEK = "erp-statik-v1";
const CEVRIMDISI = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Çevrimdışı</title><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center"><h1>İnternet bağlantısı yok</h1><p>Bağlantı geldiğinde sayfayı yenileyin.</p></div></body></html>`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(ONBELLEK).then((c) => c.addAll(["/icons/icon-192.png", "/icons/icon.svg"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((k) => Promise.all(k.filter((x) => x !== ONBELLEK).map((x) => caches.delete(x)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (r) =>
          r ||
          fetch(req).then((res) => {
            const kopya = res.clone();
            caches.open(ONBELLEK).then((c) => c.put(req, kopya));
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(() => new Response(CEVRIMDISI, { headers: { "content-type": "text/html; charset=utf-8" } })),
    );
  }
});
