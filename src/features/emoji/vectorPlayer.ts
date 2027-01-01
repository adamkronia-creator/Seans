import wasm from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url';

const cache = new Map<string, Promise<ArrayBuffer>>();
function animation(src: string) {
  let data = cache.get(src);
  if (!data) {
    data = fetch(src).then(response => {
      if (!response.ok) throw new Error(String(response.status));
      return response.arrayBuffer();
    }).catch(error => {
      if (cache.get(src) === data) cache.delete(src);
      throw error;
    });
  }
  cache.delete(src);
  cache.set(src, data);
  if (cache.size > 64) cache.delete(cache.keys().next().value!);
  return data;
}

let thread: Worker | undefined;
let serial = 0;
let idle: number;
const targets = new Map<number, HTMLCanvasElement>();
function worker() {
  if (!thread) {
    thread = new Worker(new URL('./frames.worker.ts', import.meta.url), { type: 'module' });
    thread.postMessage(new URL(wasm, location.href).href);
    thread.onmessage = ({ data }: MessageEvent<number>) => {
      const canvas = targets.get(data);
      if (canvas) canvas.dataset.ready = '';
    };
  }
  return thread;
}

function releaseIdleWorker() {
  window.clearTimeout(idle);
  if (!targets.size) idle = window.setTimeout(() => {
    thread?.terminate();
    thread = undefined;
  }, 30000);
}

export function prepare(src: string) {
  if (typeof Worker === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return;
  worker();
  releaseIdleWorker();
  void animation(src).catch(() => { /* Повторим при показе. */ });
}

export async function play(canvas: HTMLCanvasElement, src: string, cancelled: () => boolean) {
  const data = await animation(src);
  if (!canvas.isConnected || cancelled()) return () => {};
  if (typeof Worker !== 'undefined' && typeof canvas.transferControlToOffscreen === 'function') {
    try {
      const pool = worker();
      const id = ++serial;
      const side = Math.max(1, Math.ceil(canvas.clientWidth * devicePixelRatio));
      canvas.width = canvas.height = side;
      const output = canvas.transferControlToOffscreen();
      const copy = data.slice(0);
      pool.postMessage({ id, canvas: output, data: copy, src }, [output, copy]);
      targets.set(id, canvas);
      window.clearTimeout(idle);
      return () => {
        targets.delete(id);
        pool.postMessage(id);
        releaseIdleWorker();
      };
    } catch { /* Нет доступа к Worker или OffscreenCanvas. */ }
  }
  const { DotLottie } = await import('@lottiefiles/dotlottie-web');
  if (!canvas.isConnected || cancelled()) return () => {};
  DotLottie.setWasmUrl(wasm);
  const player = new DotLottie({ canvas, data: data.slice(0), autoplay: true, loop: true, useFrameInterpolation: false });
  const ready = () => {
    canvas.dataset.ready = '';
    player.removeEventListener('render', ready);
  };
  player.addEventListener('render', ready);
  return () => player.destroy();
}
