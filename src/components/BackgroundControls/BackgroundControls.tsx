import { useRef, useState, type CSSProperties } from 'react';
import './BackgroundControls.css';
import '../../styles/segmented-control.css';
import '../AttachSheet/AttachSheet.css';
import { addToNamedAlbum } from '../../data/profile';
import { uploadPhotos } from '../Profile/upload';
import dawn from '../../assets/bg-default.webp';
import { IconSheetPalette } from '../icons';
import IconBlur from '../../assets/icons/solar/radial-blur.svg?react';
import IconText from '../../assets/icons/solar/text-format.svg?react';
import { IconCamera, IconCheck } from '../Profile/ProfileIcons';
import {
  currentBackgroundId,
  getBackgrounds,
  getBlur,
  getInkPref,
  isWhiteBackground,
  removeBackground,
  resetBackground,
  selectBackground,
  selectWhiteBackground,
  setBackgroundFromFile,
  setBlur,
  setInkPref,
  type InkPref,
} from '../../utils/appearance';

const INKS: { id: InkPref; label: string }[] = [
  { id: 'auto', label: 'Авто' },
  { id: 'dark', label: 'Тёмный' },
  { id: 'light', label: 'Белый' },
];

/** Выбор белой темы или обоев и их настройка. */
export function BackgroundControls() {
  const file = useRef<HTMLInputElement>(null);
  const [blur, setBlurState] = useState(getBlur);
  const ink = getInkPref();
  const [failed, setFailed] = useState(false);
  const [, setTick] = useState(0);
  const refresh = () => setTick((n) => n + 1);
  const list = getBackgrounds();
  const selected = currentBackgroundId();
  const white = isWhiteBackground();
  const defaultSelected = selected === null && !white;
  return (
    <>
      <div className="at-card">
        <ul className="at-photos">
          <li>
            <button type="button" className="at-photo at-photo--camera" aria-label="Загрузить фон" onClick={() => file.current?.click()}>
              <IconCamera />
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`at-photo${defaultSelected ? ' at-photo--on' : ''}`}
              aria-label="Фон по умолчанию"
              aria-pressed={defaultSelected}
              onClick={() => {
                resetBackground();
                refresh();
              }}
            >
              <img src={dawn} alt="" />
              {defaultSelected && (
                <span className="pf-check">
                  <IconCheck />
                </span>
              )}
            </button>
          </li>
          {list.map((bg, i) => (
            <li key={bg.id}>
              <button
                type="button"
                className={`at-photo${bg.id === selected ? ' at-photo--on' : ''}`}
                aria-label={`Мой фон ${i + 1}`}
                aria-pressed={bg.id === selected}
                onClick={async () => {
                  await selectBackground(bg.id);
                  refresh();
                }}
              >
                <img src={bg.data} alt="" />
                {bg.id === selected && (
                  <span className="pf-check">
                    <IconCheck />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        {failed && <p className="bg-sheet__note">Не удалось прочитать файл: нужна картинка.</p>}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) {
              const ok = await setBackgroundFromFile(f);
              setFailed(!ok);
              // Загруженный фон складывается и в альбом «Фон приложения» в галерее
              if (ok) {
                const { added } = await uploadPhotos([f], () => {});
                if (added.length > 0) addToNamedAlbum('Фон приложения', added);
              }
            }
            refresh();
          }}
        />
      </div>
      {selected && (
        <button
          type="button"
          className="sheet__card pf-remove"
          onClick={() => {
            removeBackground(selected);
            refresh();
          }}
        >
          Удалить выбранный фон
        </button>
      )}

      <section className="sheet__card bg-sheet__card" aria-labelledby="bg-color-label">
        <div className="bg-sheet__label" id="bg-color-label">
          <IconSheetPalette className="sheet__toggle-icon" aria-hidden="true" />
          <span>Цвет фона</span>
        </div>
        <button type="button" className="bg-sheet__white" aria-pressed={white} onClick={() => {
          selectWhiteBackground();
          refresh();
        }}>
          <span className="bg-sheet__swatch" aria-hidden="true" />
          Белый
          {white && <IconCheck aria-hidden="true" />}
        </button>
      </section>

      {!white && <>
        <section className="sheet__card bg-sheet__card">
          <label className="bg-sheet__label" htmlFor="bg-blur">
            <IconBlur className="sheet__toggle-icon" aria-hidden="true" />
            <span>Размытие</span>
            <output className="bg-sheet__value">{blur}</output>
          </label>
          <input
            id="bg-blur"
            className="bg-sheet__range"
            type="range"
            min={0}
            max={60}
            step={1}
            value={blur}
            onChange={(e) => {
              const v = Number(e.target.value);
              setBlurState(v);
              setBlur(v);
            }}
          />
        </section>

        <section className="sheet__card bg-sheet__card">
          <div className="bg-sheet__label" id="bg-ink-label">
            <IconText className="sheet__toggle-icon" aria-hidden="true" />
            <span>Цвет текста</span>
          </div>
          <div
            className="segmented-control"
            role="radiogroup"
            aria-labelledby="bg-ink-label"
            style={{ '--seg-i': Math.max(0, INKS.findIndex((x) => x.id === ink)), '--seg-n': INKS.length } as CSSProperties}
          >
            {INKS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={ink === id}
                className="segmented-control__item"
                onClick={() => {
                  setInkPref(id);
                  refresh();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </>}
    </>
  );
}
