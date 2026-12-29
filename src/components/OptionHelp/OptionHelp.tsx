import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconTestQuestion } from '../icons';
import { Frame } from '../Frame/Frame';
import { OPTION_HELP, type OptionHelp as Help, type OptionHelpId } from '../../data/optionHelp';
import { slidesFor, useHelpTest, type HelpTest } from './HelpContext';
import { reducedMotion } from '../../utils/swipe';
import './OptionHelp.css';
import './HelpScenes.css';

// Демонстрационные экраны используют бланки и заключения. Подключаем их при открытии подсказки.
const HelpSceneView = lazy(() => import('./HelpScenes').then(m => ({ default: m.HelpSceneView })));

interface OptionHelpProps {
  id: OptionHelpId;
  /** «В углу»: значок стоит в шапке карточки без отступа слева, а не после слова */
  corner?: boolean;
  text?: string;
}

/** Значок «?» справа от названия настройки: по нажатию открывается окно с каруселью скриншотов и пояснениями */
export function OptionHelp({ id, corner, text }: OptionHelpProps) {
  const help = OPTION_HELP[id];
  const [open, setOpen] = useState(false);
  const ctx = useHelpTest();

  return (
    <>
      <button
        type="button"
        className={text ? 'completion__help' : `option-help${corner ? ' option-help--corner' : ''}`}
        aria-haspopup="dialog"
        aria-label={text ?? `Что это: ${help.title}`}
        onClick={() => setOpen(true)}
      >
        {text ?? <IconTestQuestion aria-hidden="true" />}
      </button>
      {open && ctx && <HelpSheet help={help} ctx={ctx} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Окно подсказки, как у Telegram: сверху карусель макетов на цветной подложке, под ней крупная подпись, точки и «Понятно» */
function HelpSheet({ help, ctx, onClose }: { help: Help; ctx: HelpTest; onClose: () => void }) {
  const slides = slidesFor(help.slides, ctx);
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLUListElement>(null);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // Окно открыто: фокус внутри него, и стрелки сразу листают скриншоты
  useEffect(() => track.current?.focus({ preventScroll: true }), []);

  /** Расстояние между началами соседних слайдов: слайд плюс промежуток */
  const stepOf = (el: HTMLElement) => {
    const [first, second] = Array.from(el.children) as HTMLElement[];
    return second ? second.offsetLeft - first.offsetLeft : el.clientWidth;
  };

  // Слайды выровнены по центру с одинаковыми полями по краям, поэтому слайд i стоит по центру при scrollLeft = i × шаг
  const onScroll = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = track.current;
      if (!el) return;
      const next = Math.round(el.scrollLeft / stepOf(el));
      setIndex(Math.min(slides.length - 1, Math.max(0, next)));
    });
  };

  const goTo = (target: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.min(slides.length - 1, Math.max(0, target));
    el.scrollTo({ left: next * stepOf(el), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!way) return;
    e.preventDefault();
    goTo(index + way);
  };

  const current = slides[index];

  return (
    <Frame title={help.title} className="option-help-sheet" hideHeading onClose={onClose}
      cancel={false} action={{ label: 'Понятно', run: onClose }}>
      <div className="oh" role="region" aria-roledescription="карусель" aria-label={`${help.title}: макеты`}>
        <ul className="oh__track" ref={track} tabIndex={0} data-hscroll onScroll={onScroll} onKeyDown={onKeyDown}>
          {slides.map((slide, i) => (
            <li
              key={slide.scene}
              className="oh__slide"
              role="group"
              aria-roledescription="слайд"
              aria-label={`${i + 1} из ${slides.length}`}
              onClick={() => i !== index && goTo(i)}
            >
              <figure className={`oh__shot${i === index ? ' oh__shot--on' : ''}`}>
                <Suspense fallback={<div className="hs skeleton" aria-hidden="true" />}>
                  <HelpSceneView slide={slide} ctx={ctx} />
                </Suspense>
              </figure>
            </li>
          ))}
        </ul>

        <div className="oh__dots">
          {slides.map((slide, i) => (
            <button
              key={slide.scene}
              type="button"
              className="oh__dot"
              aria-label={`Слайд ${i + 1} из ${slides.length}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
      </div>

      {/* Подписи лежат друг на друге в одной ячейке: окно не меняет высоту, когда подпись меняется */}
      <div className="oh__captions" aria-hidden="true">
        {slides.map((slide, i) => (
          <div key={slide.scene} className={`oh__caption${i === index ? ' oh__caption--on' : ''}`}>
            <h3 className="oh__title">{slide.title}</h3>
            {slide.text.split('\n').map((para) => (
              <p key={para} className="oh__text">
                {para}
              </p>
            ))}
          </div>
        ))}
      </div>
      {/* Для экранных читалок подпись читается один раз, при смене скриншота */}
      <p className="visually-hidden" aria-live="polite">
        {current.title}. {current.text.replace('\n', ' ')}
      </p>
    </Frame>
  );
}
