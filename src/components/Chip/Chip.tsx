import Close from '../../assets/icons/solar/close.svg?react';
import { collectionPaint } from './collectionPaint';
import { reducedMotion } from '../../utils/swipe';
import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEventHandler, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Badge } from '../Badge/Badge';
import type { Tone } from '../../utils/tone';
import { askRemoveFolder, useFolderEditing } from '../../data/folderEdit';
import type { FolderPaint, FolderScope } from '../../data/folders';
import './Chip.css';

/** Сколько держать палец, чтобы это было долгое нажатие: как у сообщений в чате */
const LONG_PRESS_MS = 450;
/** Сдвиг пальца, после которого это уже прокрутка ряда, а не долгое нажатие */
const SLOP = 10;
/** Столько после открытия меню по таймеру контекстное меню браузера считается эхом того же касания (приходит через доли секунды) */
const ECHO_MS = 1000;

interface ChipProps {
  children?: ReactNode;
  count?: number;
  showZero?: boolean;
  /** Число в кружке приглушено: уведомления этого чипса выключены */
  muted?: boolean;
  active?: boolean;
  onClick?: () => void;
  /**
   * Долгое нажатие, правая кнопка мыши или клавиша меню: у чипса есть своё меню (как у папок в Telegram).
   * Получает сам чипс, чтобы меню встало рядом с ним. Нажатие, которое открыло меню, чипс не выбирает.
   */
  onLongPress?: (chip: HTMLElement) => void;
  ariaLabel?: string;
  /** В tablist активная вкладка получает фокус, стрелки переключают соседей. */
  onTabKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
  /** Дополнительный класс (затемнение пустого раздела и т.п.) */
  className?: string;
  /** За чипсом идут страницы пейджера: цвет перетекает вслед за пальцем (см. followChips) */
  follow?: boolean;
  /**
   * Вкладка-значок: в покое только значок, а у выбранной (и у наведённой мышью) плавно раскрывается подпись из children.
   * Раскрытие идёт за страницами пейджера так же, как цвет (см. followChips)
   */
  icon?: ReactNode;
  /**
   * Чипс ряда, где невыбранные сливаются в общую капсулу, а выбранный выходит из неё отдельной плашкой (шапки «Диагностики»
   * и «Заданий», история чата). Зазор и скругления на стыках идут за страницами пейджера (см. followChips и Chip.css).
   * Без split чипсы обычные: каждый отдельная пилюля, зазор между ними задаёт ряд (так в «Диалогах»)
   */
  split?: boolean;
  /** Вид содержимого: выбранный чипс заливается пастелью этого вида (см. --tone-* в tokens.css), подпись по ней тёмная. Без тона — акцентный */
  tone?: Tone;
  /** Чипс недоступен (пункт фильтра, который не даст результатов) */
  disabled?: boolean;
  /** Чипс папки: в режиме «Изменить порядок» он подрагивает, на нём значок удаления, его можно перетащить */
  folder?: { scope: FolderScope; id: string; removable?: boolean };
  /** Свой цвет заливки выбранного чипса и подписи на ней (настройки папки) */
  paint?: FolderPaint;
}

export function Chip({ children, count, showZero = false, muted = false, active = false, onClick, onLongPress, ariaLabel, onTabKeyDown, className, follow = false, icon, split = false, tone, disabled = false, folder, paint }: ChipProps) {
  const editing = useFolderEditing(folder?.scope ?? 'chats') && folder !== undefined;
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const chip = button.current;
    if (!editing || !chip || reducedMotion()) return;
    // Отпускаем чипс с текущего наклона и не трогаем transform перетаскивания.
    const wiggle = chip.animate({ rotate: ['-1.4deg', '1.4deg'] }, {
      duration: 340, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out',
      delay: chip.matches(':nth-child(even)') ? -170 : 0,
    });
    return () => {
      const rotate = getComputedStyle(chip).rotate;
      wiggle.cancel();
      if (!reducedMotion()) chip.animate({ rotate: [rotate, '0deg'] }, { duration: 200, easing: 'ease-out' });
    };
  }, [editing]);
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  /** Долгое нажатие уже открыло меню: клик, который придёт, когда палец поднимут, не должен выбирать чипс */
  const opened = useRef(false);
  /** До какого момента контекстное меню браузера — эхо уже открытого по таймеру меню (Chrome шлёт его вслед за долгим касанием) */
  const echoUntil = useRef(0);

  // В фильтрах сохраняем место под счётчик, даже если доступных материалов нет.
  const hasCount = count !== undefined && (count > 0 || showZero);
  // Эмодзи в начале или в конце названия (папки): с этой стороны отступ меньше, как у кружка с числом, чтобы рядом с круглым знаком не было лишнего места
  const text = typeof children === 'string' ? children.trim() : '';
  const emojiStart = /^\p{Extended_Pictographic}/u.test(text);
  const emojiEnd = /\p{Extended_Pictographic}\uFE0F?$/u.test(text);
  const cls = ['chip', emojiStart && 'chip--emoji-start', emojiEnd && 'chip--emoji-end', active && 'chip--active', follow && 'chip--follow', icon !== undefined && 'chip--tab', editing && 'chip--editing', split && 'chip--split', hasCount && 'chip--counted', className].filter(Boolean).join(' ');

  const stop = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    // Новое нажатие: прежняя отметка «меню открыто» устарела, даже если клика после неё не было
    opened.current = false;
    if (editing || !onLongPress || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    stop();
    const chip = e.currentTarget;
    const start = { x: e.clientX, y: e.clientY, timer: 0 };
    start.timer = window.setTimeout(() => {
      if (press.current !== start) return;
      press.current = null;
      opened.current = true;
      echoUntil.current = Date.now() + ECHO_MS;
      onLongPress(chip);
    }, LONG_PRESS_MS);
    press.current = start;
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const start = press.current;
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) stop();
  };

  const onContextMenu = (e: MouseEvent<HTMLButtonElement>) => {
    if (!onLongPress) return;
    if (editing) {
      e.preventDefault();
      return;
    }
    // Системное меню (долгое касание в Chrome, правая кнопка, клавиша меню) заменяем своим; если своё уже открыто по таймеру, второго не нужно.
    // Клавиша меню работает сколько угодно раз подряд: у неё нет жеста, который мог бы открыть меню раньше
    e.preventDefault();
    if (Date.now() < echoUntil.current) return;
    stop();
    // Если за этим придёт клик, это тот же жест: чипс он выбирать не должен
    opened.current = true;
    onLongPress(e.currentTarget);
  };

  const onTap = (e: MouseEvent<HTMLButtonElement>) => {
    // Клик от клавиатуры (detail 0) всегда обычный: отметка «меню открыто» могла остаться от мыши, у которой после долгого нажатия клика не было
    if (opened.current && e.detail > 0) {
      opened.current = false;
      return;
    }
    opened.current = false;
    if (!editing) onClick?.();
  };

  const colors = paint && collectionPaint(paint);
  const current = active ? colors?.active : colors?.inactive;
  const style = colors && {
    '--badge-bg': current?.badge,
    '--badge-on': current?.badgeInk,
    '--chip-bg': colors.active.color,
    '--chip-on': colors.active.ink,
    '--text-chip': colors.inactive.ink,
    '--chip-muted': colors.inactive.color,
  } as CSSProperties;

  return (
    <button
      type="button"
      ref={button}
      className={cls}
      onClick={onTap}
      onPointerDown={onLongPress ? onPointerDown : undefined}
      onPointerMove={onLongPress ? onPointerMove : undefined}
      onPointerUp={onLongPress ? stop : undefined}
      onPointerCancel={onLongPress ? stop : undefined}
      onPointerLeave={onLongPress ? stop : undefined}
      onContextMenu={onLongPress ? onContextMenu : undefined}
      disabled={disabled}
      role={onTabKeyDown ? 'tab' : undefined}
      aria-selected={onTabKeyDown ? active : undefined}
      tabIndex={onTabKeyDown ? (active ? 0 : -1) : undefined}
      onKeyDown={onTabKeyDown}
      aria-pressed={onTabKeyDown ? undefined : active}
      aria-label={ariaLabel}
      data-tone={tone}
      style={style}
      data-paint-color={colors?.active.color}
      data-folder-id={editing ? folder?.id : undefined}
      data-no-swipe={editing ? '' : undefined}
    >
      {icon !== undefined ? (
        <>
          <span className="chip__icon" aria-hidden="true">
            {icon}
          </span>
          <span className="chip__reveal">
            <span className="chip__label">{children}</span>
          </span>
        </>
      ) : folder || (follow && hasCount && paint) ? (
        <span className="chip__collection-name">{children}</span>
      ) : children}
      {hasCount && <Badge count={count} showZero={showZero} variant={muted ? (active ? 'quiet-inverse' : 'quiet') : active ? 'inverse' : 'neutral'} />}
      {folder && folder.removable !== false && (
        <span
          className="chip__x"
          role={editing ? 'button' : undefined}
          aria-hidden={!editing}
          aria-label={`Удалить ${folder.scope === 'tasks' ? 'сборник' : 'папку'} «${typeof children === 'string' ? children : ''}»`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (editing) askRemoveFolder(folder.scope, folder.id);
          }}
        >
          <Close aria-hidden="true" />
        </span>
      )}
    </button>
  );
}
