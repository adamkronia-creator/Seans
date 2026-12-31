import { DotLottie } from '@lottiefiles/dotlottie-web';

// Одна отрисовка для одинаковых эмодзи одного размера во всех видимых сообщениях.
interface FrameGroup {
  player: DotLottie;
  outputs: Map<number, OffscreenCanvasRenderingContext2D>;
}
type Start = { id: number; src: string; wasm: string; canvas: OffscreenCanvas; data: ArrayBuffer };
const groups = new Map<string, FrameGroup>();
const keys = new Map<number, string>();

function remove(id: number) {
  const key = keys.get(id);
  if (!key) return;
  keys.delete(id);
  const group = groups.get(key)!;
  group.outputs.delete(id);
  if (!group.outputs.size) {
    group.player.destroy();
    groups.delete(key);
  }
}

function add({ id, src, wasm, canvas, data }: Start) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const key = src + ':' + canvas.width;
  let group = groups.get(key);
  if (!group) {
    DotLottie.setWasmUrl(wasm);
    const frame = new OffscreenCanvas(canvas.width, canvas.height);
    const player = new DotLottie({
      canvas: frame, data, autoplay: true, loop: true, useFrameInterpolation: false,
      renderConfig: { autoResize: false, freezeOnOffscreen: false, devicePixelRatio: 1 },
    });
    const outputs: FrameGroup['outputs'] = new Map();
    const ready = new WeakSet<OffscreenCanvasRenderingContext2D>();
    player.addEventListener('render', () => {
      outputs.forEach((ctx, target) => {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(frame, 0, 0);
        if (!ready.has(ctx)) {
          ready.add(ctx);
          self.postMessage(target);
        }
      });
    });
    group = { player, outputs };
    groups.set(key, group);
  }
  group.outputs.set(id, context);
  keys.set(id, key);
}

self.onmessage = ({ data }: MessageEvent<Start | number>) => {
  if (typeof data === 'number') remove(data);
  else add(data);
};
