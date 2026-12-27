import type { ImgHTMLAttributes } from 'react';
import { isWhiteBackground } from '../../utils/appearance';
import './Skeleton.css';

type Props = Pick<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'className' | 'alt' | 'loading' | 'decoding' | 'draggable'>;

function settle(image: HTMLImageElement | null) {
  if (image?.complete) image.dataset.image = image.naturalWidth ? 'ready' : 'error';
}

/** Место под фото задаёт сама карточка. При смене src начинаем заново, в том числе из кеша. */
export function LoadingImage(props: Props) {
  if (!isWhiteBackground()) return <img {...props} />;
  return <img {...props} key={props.src} ref={settle} data-image="pending"
    onLoad={event => settle(event.currentTarget)} onError={event => settle(event.currentTarget)} />;
}
