let started = false;

// Подключаем кэш после первого экрана, чтобы не менять источник запросов
// между предварительной загрузкой обложек и появлением соответствующих img.
export function registerOffline() {
  if (started || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  started = true;
  const sw = navigator.serviceWorker;
  if (!sw.controller) {
    sw.addEventListener('controllerchange', () => {
      const base = new URL('./', location.href).href;
      const urls = performance.getEntriesByType('resource').map(e => e.name);
      sw.controller?.postMessage(urls.filter(url => url.startsWith(base)));
    }, { once: true });
  }
  const install = () => { void sw.register('./sw.js', { updateViaCache: 'none' }).catch(() => {}); };
  if (document.readyState === 'complete') install();
  else window.addEventListener('load', install, { once: true });
}
