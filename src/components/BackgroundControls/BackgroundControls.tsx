import { FileInput } from '../Controls/FileInput';
import { Slider } from '../Controls/Slider';
import { Button } from '../Controls/Button';
import { useRef, useState } from 'react';
import { ThemePicker } from './ThemePicker';
import './BackgroundControls.css';
import '../AttachSheet/AttachSheet.css';
import { addToNamedAlbum } from '../../data/profile';
import { uploadPhotos } from '../Profile/upload';
import dawn from '../../assets/bg-default.webp';
import IconBlur from '../../assets/icons/solar/radial-blur.svg?react';
import { IconCamera, IconCheck } from '../Profile/ProfileIcons';
import {
  currentBackgroundId,
  getBackgrounds,
  getBlur,
  removeBackground,
  resetBackground,
  selectBackground,
  setBackgroundFromFile,
  setBlur,
} from '../../utils/appearance';

/** Настройки темы, обоев и размытия. */
export function BackgroundControls() {
  const file = useRef<HTMLInputElement>(null);
  const [blur, setBlurState] = useState(getBlur);
  const [failed, setFailed] = useState(false);
  const [, setTick] = useState(0);
  const refresh = () => setTick((n) => n + 1);
  const list = getBackgrounds();
  const selected = currentBackgroundId();
  const defaultSelected = selected === null;
  return (
    <>
      <ThemePicker />
      <div className="at-card">
        <ul className="at-photos">
          <li>
            <Button className="at-photo at-photo--camera" aria-label="Загрузить фон" onClick={() => file.current?.click()}>
              <IconCamera />
            </Button>
          </li>
          <li>
            <Button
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
            </Button>
          </li>
          {list.map((bg, i) => (
            <li key={bg.id}>
              <Button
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
              </Button>
            </li>
          ))}
        </ul>
        {failed && <p className="bg-sheet__note">Не удалось прочитать файл: нужна картинка.</p>}
        <FileInput
          ref={file}
          accept="image/*"
          onFiles={async ([f]) => {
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
        <Button
          className="sheet__card pf-remove"
          onClick={() => {
            removeBackground(selected);
            refresh();
          }}
        >
          Удалить выбранный фон
        </Button>
      )}

      <section className="sheet__card bg-sheet__card">
        <label className="bg-sheet__label" htmlFor="bg-blur">
          <IconBlur className="sheet__toggle-icon" aria-hidden="true" />
          <span>Размытие</span>
          <output className="bg-sheet__value">{blur}</output>
        </label>
        <Slider
          id="bg-blur"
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
    </>
  );
}
