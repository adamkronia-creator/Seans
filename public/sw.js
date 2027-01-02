// У старых установок остался обработчик, отдающий прежний index.html из кэша.
// Отключаем его без перезагрузки открытых вкладок и без удаления данных чатов.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.registration.unregister();
  await caches.delete('seans-static:' + self.registration.scope);
})()));
