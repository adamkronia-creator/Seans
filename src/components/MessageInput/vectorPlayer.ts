import { DotLottie } from '@lottiefiles/dotlottie-web';
import wasm from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url';

DotLottie.setWasmUrl(wasm);
const cache = new Map<string, Promise<ArrayBuffer>>();

export async function play(canvas: HTMLCanvasElement, src: string) {
  if (!cache.has(src)) {
    cache.set(src, fetch(src).then(response => {
      if (!response.ok) throw new Error(String(response.status));
      return response.arrayBuffer();
    }).catch(error => {
      cache.delete(src);
      throw error;
    }));
  }
  const data = await cache.get(src)!;
  if (!canvas.isConnected) return () => {};
  const player = new DotLottie({
    canvas, data: data.slice(0), autoplay: true, loop: true, useFrameInterpolation: false,
  });
  const ready = () => {
    canvas.dataset.ready = '';
    player.removeEventListener('render', ready);
  };
  player.addEventListener('render', ready);
  return () => {
    player.removeEventListener('render', ready);
    player.destroy();
  };
}
