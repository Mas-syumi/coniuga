/* Coniuga Service Worker
 * - 画面（navigate）: まずサーバー。受け取れたら index として保管。失敗か4秒無応答のときだけ保管分を出す。
 * - 一覧（shell-manifest.json）にあるファイル: 保管分を先に使い、無ければ取りに行って保管。
 * - 一覧は「入るとき」と「画面の最新版を受け取れたとき」に取り直し、変わった分だけ更新、消えた分は削除。
 * - GET 以外、よそのサーバー、/__/（Firebase Hosting の予約パス）には触らない。
 */
const CACHE_PREFIX = 'coniuga-shell-';
const CACHE = CACHE_PREFIX + 'v1'; // Service Worker の処理を変えたら番号を上げる
const NAV_TIMEOUT_MS = 4000;
const MATCH = { ignoreVary: true };

const SCOPE = self.registration.scope;                 // 例: https://example.github.io/coniuga/
const INDEX_URL = new URL('./', SCOPE).href;            // 画面（index.html）の保管キー
const SHELL_URL = new URL('shell-manifest.json', SCOPE).href;
const SCOPE_PATH = new URL(SCOPE).pathname;

function isIndexPath(pathname) {
  return pathname === SCOPE_PATH || pathname === SCOPE_PATH + 'index.html';
}

let syncing = null;
function syncShell({ strict = false } = {}) {
  // 同時に何度も走らないようにまとめる
  if (syncing) return syncing;
  syncing = (async () => {
    const res = await fetch(SHELL_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('shell-manifest: ' + res.status);
    const next = await res.clone().json();
    const cache = await caches.open(CACHE);

    let prevRev = {};
    const prevRes = await cache.match(SHELL_URL, MATCH);
    if (prevRes) {
      try { for (const f of (await prevRes.json()).files) prevRev[new URL(f.url, SCOPE).href] = f.rev; } catch (e) {}
    }

    const wanted = new Set([SHELL_URL]);
    const failures = [];
    await Promise.all(next.files.map(async (f) => {
      const url = new URL(f.url, SCOPE).href;
      wanted.add(url);
      const have = await cache.match(url, MATCH);
      if (have && prevRev[url] === f.rev) return;
      try {
        const r = await fetch(url, { cache: 'no-cache' });
        if (!r.ok) throw new Error(url + ': ' + r.status);
        await cache.put(url, r);
      } catch (e) { failures.push(e); }
    }));
    if (failures.length) {
      if (strict) throw failures[0];
      return; // 一部失敗したら一覧は更新しない（次の機会にもう一度）
    }

    for (const req of await cache.keys()) {
      if (!wanted.has(req.url)) await cache.delete(req);
    }
    await cache.put(SHELL_URL, res);
  })().finally(() => { syncing = null; });
  return syncing;
}

self.addEventListener('install', (event) => {
  event.waitUntil(syncShell({ strict: true }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(CACHE_PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__/') || url.pathname.includes('/__/')) return;
  if (!url.href.startsWith(SCOPE)) return;
  if (url.href === SHELL_URL) return;

  if (req.mode === 'navigate') {
    if (isIndexPath(url.pathname)) event.respondWith(navigate(event));
    return;
  }
  event.respondWith(cacheFirst(req));
});

async function navigate(event) {
  let saved = Promise.resolve();
  const net = fetch(event.request).then((r) => {
    if (r.ok && r.type === 'basic') {
      const copy = r.clone();
      saved = caches.open(CACHE)
        .then((c) => c.put(INDEX_URL, copy))
        .then(() => syncShell())
        .catch(() => {});
    }
    return r;
  });
  event.waitUntil(net.then(() => saved, () => {}));

  const timeout = new Promise((resolve) => setTimeout(() => resolve('timeout'), NAV_TIMEOUT_MS));
  try {
    const first = await Promise.race([net, timeout]);
    if (first !== 'timeout') return first;
  } catch (e) { /* 通信失敗 → 保管分へ */ }

  const cached = await caches.match(INDEX_URL, MATCH);
  if (cached) return cached;
  return net; // 保管分が無ければ、サーバーの返事を待つしかない
}

async function cacheFirst(req) {
  const cached = await caches.match(req, MATCH);
  if (cached) return cached;
  const r = await fetch(req);
  if (r.ok && r.type === 'basic') {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return r;
}
