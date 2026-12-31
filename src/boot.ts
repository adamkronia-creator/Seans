import { collectExpired, restoreText } from './shared/storage/sessionVault';

async function boot() {
  try {
    await restoreText();
    await import('./main');
    void collectExpired().catch(() => {});
  } catch {
    // Не затираем не прочитанную историю пустыми данными.
    const root = document.getElementById('root')!;
    const retry = document.createElement('button');
    retry.textContent = 'Не удалось открыть «Сеанс». Повторить';
    retry.onclick = () => location.reload();
    root.replaceChildren(retry);
  }
}

void boot();
