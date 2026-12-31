import { lazy, Suspense, type ComponentProps } from 'react';

const Picker = lazy(() => import('./Picker').then(m => ({ default: m.EmojiPanel })));

export function EmojiPanel(props: ComponentProps<typeof Picker>) {
  return <Suspense fallback={<div className="emoji-panel" aria-busy="true" />}><Picker {...props} /></Suspense>;
}
