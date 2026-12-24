// 快取 App 外殼和角色圖片，讓網路不穩時也打得開；API 一律走網路。
const CACHE = "ic8-shell-v90";
const SHELL = ["/", "/style.css", "/js/core.js", "/js/summary.js", "/js/activity.js", "/js/analysis.js",
  "/js/me.js", "/js/brief.js", "/js/apple.js", "/js/demo.js", "/js/demo3d.js", "/js/strength.js", "/js/learn.js", "/js/runner.js", "/js/share.js", "/js/main.js", "/manifest.webmanifest", "/characters/manifest.json", "/icons/apple-touch-icon.png"];

const PICS = "ic8-pics";         // 角色圖片另外放，App 改版時不用整批重下

// 改版時把已經沒在用的舊版圖片清掉（manifest／rigs 裡沒列到的網址）
async function prunePics() {
  try {
    const txt = (await Promise.all(["/characters/manifest.json", "/characters/rigs.json"].map((u) => fetch(u, { cache: "no-cache" }).then((r) => r.text())))).join(" ");
    const c = await caches.open(PICS);
    for (const req of await c.keys()) {
      const u = new URL(req.url);
      if (!txt.includes(u.pathname + u.search)) await c.delete(req);
    }
  } catch {}
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PICS && k !== "ic8-api").map((k) => caches.delete(k))))
    .then(prunePics)
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/cal/")) return;
  // 角色圖片網址帶指紋（?v=…）：內容不會變，手機裡有就直接用，不用再下載
  if (url.pathname.startsWith("/characters/") && url.searchParams.has("v")) {
    e.respondWith(caches.open(PICS).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }))));
    return;
  }
  // 其他：網路優先 → 更新後立刻生效；但網路太慢（4 秒還沒回）或斷線，就先用手機裡的版本開起來
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const fromCache = () => caches.match(e.request).then((hit) => hit && !done && ((done = true), resolve(hit)));
    const timer = setTimeout(fromCache, 4000);
    fetch(e.request, { cache: "no-cache" }).then((r) => {
      clearTimeout(timer);
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      if (!done) { done = true; resolve(r); }
    }).catch(() => {
      clearTimeout(timer);
      caches.match(e.request).then((hit) => { if (!done) { done = true; resolve(hit || Response.error()); } });
    });
  }));
});

// 晨報、晚報推播
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "跑課", {
    body: d.body || "", icon: "/icons/apple-touch-icon.png", badge: "/icons/apple-touch-icon.png", data: { url: d.url || "/" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
