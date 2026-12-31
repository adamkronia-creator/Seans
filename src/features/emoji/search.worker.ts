import { findEmoji } from './emojiSearch';

self.onmessage = ({ data }: MessageEvent<{ id: number; args: Parameters<typeof findEmoji> }>) => {
  self.postMessage({ id: data.id, items: findEmoji(...data.args) });
};
