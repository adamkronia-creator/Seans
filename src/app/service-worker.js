// Манифест подставляется при сборке. У каждого проекта свой кэш даже на общем github.io.
const scope = self.registration.scope;
const name = 'seans-static:' + scope;
const entries = new Map(Object.entries(manifest.revisions).map(([path, hash]) => {
  const url = new URL(path, scope).href;
  return [url, url + '?revision=' + hash];
}));

async function load(url, installing = false) {
  const key = entries.get(url);
  const cache = await caches.open(name);
  const found = await cache.match(key);
  if (found) return found;
  const response = await fetch(url, { cache: url.startsWith(scope + 'assets/') ? 'force-cache' : 'no-cache', credentials: 'omit' });
  if (response.ok && !response.redirected) {
    await cache.put(key, response.clone()).catch(error => { if (installing) throw error; });
  } else if (installing) throw new Error('Не удалось получить ' + url);
  return response;
}

self.addEventListener('install', event => {
  // Новая сборка ждёт закрытия старых вкладок, не перезагружая черновики.
  event.waitUntil(Promise.all(manifest.shell.map(path => load(new URL(path, scope).href, true))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    const keep = new Set(entries.values());
    await Promise.all((await cache.keys()).filter(req => !keep.has(req.url)).map(req => cache.delete(req)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range') || request.headers.has('authorization')) return;
  const target = request.url.split('#', 1)[0];
  const url = target === scope ? scope + 'index.html' : target;
  if (entries.has(url)) event.respondWith(load(url).catch(() => fetch(request)));
});
// Ресурсы, показанные до первой активации, доступны после перезагрузки без сети.
self.addEventListener('message', event => {
  if (!Array.isArray(event.data)) return;
  const urls = [...new Set(event.data)].filter(url => entries.has(url));
  event.waitUntil(Promise.allSettled(urls.map(url => load(url))));
});
