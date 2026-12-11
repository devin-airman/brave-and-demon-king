/* =========================================================
   《勇者與魔王》PWA Service Worker（離線快取 ＋ GitHub 自動更新）
   ========================================================= */
const SW_VERSION = "v3.0.1"; // 每次更新推上 GitHub 時只需將此版本號 +1，玩家連網重開即會自動更新
const CACHE_NAME = "brave-vs-demon-" + SW_VERSION;
const CACHE_PREFIX = "brave-vs-demon-";

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./style.css",
  "./config.js",
  "./data.js",
  "./sprites_v2.js",
  "./anim_stage.js",
  "./game.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // .png 圖示採 Cache-First（快取優先，未命中才聯網並回寫）
  if (/\.png$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => new Response("", { status: 503 }));
      })
    );
    return;
  }

  // 其餘頁面／JS／CSS／JSON 採 Network-First with Cache Fallback（連網優先抓新版並回寫，離線秒回快取）
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("Offline resource unavailable", {
            status: 503,
            statusText: "Service Unavailable",
          });
        })
      )
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
