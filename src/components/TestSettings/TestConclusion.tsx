import Overview from '../../assets/icons/solar/widget.svg?react';
import Chart from '../../assets/icons/solar/chart-2.svg?react';
import Conclusion from '../../assets/icons/solar/clipboard-text.svg?react';
import { moveToPanel } from './DocumentMotion';
import { isWhiteBackground } from '../../utils/appearance';
import { MaterialLinks } from './SettingsPanels';
import { useAnimatedScore, ScoreCount } from './TestOutcome';
import { reducedMotion } from '../../utils/swipe';
import ArrowDownIcon from '../../assets/icons/solar/arrow-down.svg?react';
import { createContext, useContext, useId, useMemo, useRef, useLayoutEffect, useState, type ReactNode } from 'react';
import { IconTestReportExtra, IconTestReportMain } from '../icons';
import { levelOf, levelsOf, showsCode, type ConclusionLevel, type ConclusionData, type ConclusionScale } from '../../data/conclusions';
import { useRevealOnce } from '../../utils/useRevealOnce';
import { ScaleSortButton, type ScaleOrder } from './ScaleSort';
import { FormPanel } from './FormPanel';
import { TestFeed, TestInfoRow, type FeedNavigation, type FeedSection } from './TestSettingsFeed';
import './TestSettings.css';
import './TestConclusion.css';

function ConclusionPanel({ title, badge, id, children }: {
  title: string;
  badge?: ReactNode;
  id: string;
  children: ReactNode;
}) {
  return (
    <FormPanel title={title} id={id} diary action={badge} className="conclusion-panel">
      {() => children}
    </FormPanel>
  );
}

/** Число для показа: десятичная запятая и до двух знаков («3,2», «1,24»), целые без дроби */
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Ось: подписи стоят над своими местами на полосе (та же геометрия, что у строк) */
/** Подписи оси шкалы без диапазонов: начало и конец числами, посередине 25%, 50% и 75% */
const percentTicks = (max: number) => [0, max * 0.25, max * 0.5, max * 0.75, max];

function Axis({
  kind,
  ticks,
  max,
  flat,
  percent,
}: {
  kind: 'main' | 'extra' | 'single';
  ticks: number[];
  max: number;
  flat?: boolean;
  percent?: boolean;
}) {
  return (
    <div className={`cc-axis cc-axis--${kind}${flat ? ' cc-axis--flat' : ''}`} aria-hidden="true">
      <div className="cc-axis__scale">
        {ticks.map((v) => (
          <span key={v} style={{ left: `${(v / max) * 100}%` }}>
            {percent && v > 0 && v < max ? `${Math.round((v / max) * 100)}%` : fmt(v)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Полное название шкалы над столбцом: «Ипохондрия (Hs)», при общих диаграммах с номером — «1. Ипохондрия (Hs)».
 * Код в скобках не переносится по дефису («ЭД-С» на узком экране не должен разорваться), номер не отрывается от названия.
 */
function RowName({ data, scale, index }: { data: ConclusionData; scale: ConclusionScale; index: number }) {
  return (
    <span className="cc-bar__name">
      {data.overview ? `${index + 1}.\u00A0` : ''}
      {scale.name}
      {data.scales.length > 1 && showsCode(data, scale) && (
        <>
          {' '}
          <span className="cc-bar__code">({scale.code})</span>
        </>
      )}
    </span>
  );
}

/** Диапазон баллов через короткое тире без пробелов: «40 — 69» → «40–69» */
const rangeText = (range: string) => range.replace(/\s+—\s+/g, '–');

/** Описание шкалы с большой буквы: в данных оно записано продолжением («— оценивает …»), а на экране стоит отдельным абзацем */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Склонение: 1 балл, 2–4 балла, 5–20 баллов */
function pointsWord(n: number) {
  if (!Number.isInteger(n)) return 'балла'; // 3,2 балла
  const last = n % 10;
  if (n % 100 >= 11 && n % 100 <= 14) return 'баллов';
  if (last === 1) return 'балл';
  return last >= 2 && last <= 4 ? 'балла' : 'баллов';
}

function Legend({ data }: { data: ConclusionData }) {
  return (
    <ul className="cc-legend">
      {data.levels.map((level) => (
        <li key={level.key} className={`cc-chip cc-chip--${level.tone}`}>
          <span className="cc-chip__dot" />
          {level.legend}
        </li>
      ))}
    </ul>
  );
}

/** Полоса шкалы: заливка цвета диапазона, значение у конца полосы, белые линии на границах диапазонов */
const PriorScores = createContext<Record<string, number> | undefined>(undefined);

function Bar({ data, scale, max = scale.max }: { data: ConclusionData; scale: ConclusionScale; max?: number }) {
  const previous = useContext(PriorScores)?.[scale.code];
  const pct = (scale.score / max) * 100;
  const tone = scale.leveled ? levelOf(data, scale.score, scale).tone : 'accent';
  // Заливка вырастает, когда полоса впервые попала на экран (стили data-reveal в TestConclusion.css)
  const [track, seen] = useRevealOnce<HTMLSpanElement>();
  return (
    <span ref={track} className="cc-track" data-reveal={seen ? 'in' : 'out'}>
      {scale.leveled &&
        levelsOf(data, scale)
          .filter((l) => l.from > 0)
          .map((l) => <span key={l.key} className="cc-norm" style={{ left: `${(l.from / max) * 100}%` }} aria-hidden="true" />)}
      <span className={`cc-fill cc-fill--${tone}`} style={{ width: `${pct}%` }} />
      {previous !== undefined && <span className="bar-history" aria-label={'В прошлый раз ' + fmt(previous)}
        style={{ left: 100 * previous / max + '%' }} />}
      {/* У почти полной полосы справа не остаётся места: значение уходит внутрь полосы */}
      <span
        className={`cc-value${pct > 88 ? ` cc-value--inside${tone === 'yellow' ? ' cc-value--dark' : ''}` : ''}`}
        style={pct > 88 ? { right: `calc(${100 - pct}% + 6px)` } : { left: `calc(${pct}% + 4px)` }}
      >
        <ScoreCount score={scale.score} />
      </span>
    </span>
  );
}

/** Значок статуса: галочка в круге (всё в порядке) или восклицательный знак (нужно внимание) */
function StatusIcon({ ok }: { ok: boolean }) {
  const [ref, seen] = useRevealOnce<SVGSVGElement>();
  return (
    <svg ref={ref} data-confirmed={ok && seen} viewBox={ok ? "0 0 24 24" : "0 0 32 32"} fill="currentColor" aria-hidden="true">
      {ok ? (
        <path d="M5 13L9 17L19 7" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M15 9.5a1 1 0 0 1 2 0v7a1 1 0 0 1-2 0v-7ZM16 19.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z" />
      )}
      {!ok && <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M15.9998 1.66675C8.08376 1.66675 1.6665 8.084 1.6665 16.0001C1.6665 23.9162 8.08376 30.3334 15.9998 30.3334C23.916 30.3334 30.3332 23.9162 30.3332 16.0001C30.3332 8.084 23.916 1.66675 15.9998 1.66675ZM3.6665 16.0001C3.6665 9.18857 9.18833 3.66675 15.9998 3.66675C22.8113 3.66675 28.3332 9.18857 28.3332 16.0001C28.3332 22.8115 22.8113 28.3334 15.9998 28.3334C9.18833 28.3334 3.6665 22.8115 3.6665 16.0001Z"
      />}
    </svg>
  );
}

/** Сколько шкал должно быть в блоке «Основные шкалы», чтобы в нём появилась сортировка */
const SORT_FROM = 4;

function ScaleCharts({
  data,
  title,
  id,
  scales,
  legend,
  validity,
  axisEach,
  sortable,
  onOpen,
}: {
  data: ConclusionData;
  title: string;
  id: string;
  scales: ConclusionScale[];
  legend?: boolean;
  validity?: boolean;
  /** Подпись оси под каждым столбцом (когда у шкал разные диапазоны) вместо одной общей внизу */
  axisEach?: boolean;
  /** Основные шкалы: если их больше трёх, в заголовке есть кнопка порядка (от большего к меньшему и наоборот) */
  sortable?: boolean;
  onOpen: (code: string) => void;
}) {
  const [order, setOrder] = useState<ScaleOrder>('none');
  const list = useRef<HTMLUListElement>(null);
  const positions = useRef(new Map<Element, number>());
  const sort = (next: ScaleOrder) => {
    if (list.current && !reducedMotion()) {
      for (const row of list.current.children) positions.current.set(row, row.getBoundingClientRect().top);
    }
    setOrder(next);
  };
  useLayoutEffect(() => {
    if (!positions.current.size) return;
    const changes = Array.from(positions.current, ([row, top]) => {
      row.getAnimations().forEach(a => a.cancel());
      return { row, dy: top - row.getBoundingClientRect().top };
    });
    positions.current.clear();
    for (const { row, dy } of changes) if (dy) {
      row.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }],
        { duration: 400, easing: 'cubic-bezier(.2,.8,.25,1)' });
    }
  }, [order]);
  const canSort = !!sortable && scales.length >= SORT_FROM;
  // Порядок по длине полосы (доля от максимума шкалы); у равных остаётся порядок теста
  const rows = useMemo(() => {
    if (!canSort || order === 'none') return scales;
    const sign = order === 'desc' ? -1 : 1;
    const share = (s: ConclusionScale) => s.score / s.max;
    return scales
      .map((s, i) => ({ s, i }))
      .sort((a, b) => sign * (share(a.s) - share(b.s)) || a.i - b.i)
      .map(({ s }) => s);
  }, [scales, canSort, order]);
  return (
    <ConclusionPanel title={title} id={id} badge={canSort ? <ScaleSortButton order={order} onChange={sort} /> : undefined}>
      <div className="cc-chart cc-chart--flat">
        <ul ref={list} className="cc-bars cc-bars--main">
          {rows.map((s, i) => (
            <li key={s.code} id={`cc-bar-${s.code}`}>
              {/* Строка целиком ведёт к описанию шкалы; из карточки та же полоса ведёт обратно */}
              <div
                className="cc-row"
                role="button"
                tabIndex={0}
                aria-label={`К описанию шкалы ${s.name}`}
                onClick={() => onOpen(s.code)}
                onKeyDown={(e) => e.key === 'Enter' && onOpen(s.code)}
              >
                {data.polar && (s.chartName ?? s.name).includes(' — ') ? (
                  <span className="cc-bar__name cc-bar__name--polar">
                    {(s.chartName ?? s.name).split(' — ').map((pole, k) => (
                      <span key={k}>{pole}</span>
                    ))}
                  </span>
                ) : (
                <span className="cc-bar__name">
                  {data.overview ? `${i + 1}.\u00A0` : ''}
                  {s.chartName ?? s.name}
                  {scales.length > 1 && showsCode(data, s) && (
                    <>
                      {' '}
                      <span className="cc-bar__code">({s.code})</span>
                    </>
                  )}
                </span>
                )}
                <div className="cc-bar">
                  <Bar data={data} scale={s} />
                </div>
                {axisEach && (
                  <Axis
                    kind="main"
                    ticks={s.leveled ? (s.ticks ?? data.ticks) : percentTicks(s.max)}
                    max={s.max}
                    percent={!s.leveled}
                    flat
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
        {!axisEach && <Axis kind="main" ticks={data.ticks} max={data.max} flat />}
      </div>
      {legend && <Legend data={data} />}
      {validity && data.validity && (
        <p className={`cc-validity${data.validity.ok ? '' : ' cc-validity--warn'}`}>
          <StatusIcon ok={data.validity.ok} />
          <span>{data.validity.text}</span>
        </p>
      )}
    </ConclusionPanel>
  );
}

/**
 * Блок диаграммы («Шкалы тестирования» или один из блоков теста): полосы шкал, под каждой подпись оси с небольшим отступом.
 * У шкалы без диапазонов полоса идёт от 0 до её собственного максимума; маркеры диапазонов внизу отделены разделителем.
 */
function ScaleBlock({
  data,
  title,
  id,
  scales,
  legend,
  onOpen,
}: {
  data: ConclusionData;
  title: string;
  id: string;
  scales: ConclusionScale[];
  legend?: boolean;
  onOpen: (code: string) => void;
}) {
  return (
    <ConclusionPanel title={title} id={id}>
      <div className="cc-chart">
        <ul className="cc-bars cc-bars--main">
          {scales.map((s, i) => {
            const Icon = s.group === 'main' ? IconTestReportMain : IconTestReportExtra;
            return (
              <li key={s.code}>
                <RowName data={data} scale={s} index={i} />
                <div className="cc-bar">
                  <Bar data={data} scale={s} max={s.leveled ? data.max : s.max} />
                  <button type="button" className="cc-icon" aria-label={`К описанию шкалы ${s.name}`} onClick={() => onOpen(s.code)}>
                    <Icon />
                  </button>
                </div>
                <Axis kind="main" ticks={s.leveled ? (s.ticks ?? data.ticks) : [0, s.max]} max={s.max} />
              </li>
            );
          })}
        </ul>
      </div>
      {legend && <Legend data={data} />}
    </ConclusionPanel>
  );
}

// Одна мягкая граница проходит по всем строкам, включая промежутки между абзацами.
function RangeCopy({ paragraphs, visible }: { paragraphs: string[]; visible: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !visible || reducedMotion()) return;
    let animation: Animation | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const height = node.offsetHeight;
      const first = node.querySelector('p');
      if (!first || !height || entry.intersectionRect.height >= height) return;
      const line = parseFloat(getComputedStyle(first).lineHeight);
      if (!Number.isFinite(line) || height <= line) return;
      // Маска вдвое выше текста. Первая строка остаётся видимой с начала прохода.
      const edge = Math.min(line, height / 2);
      const maskImage = `linear-gradient(#000 50%, transparent calc(50% + ${edge}px))`;
      animation = node.animate([
        { maskImage, maskSize: '100% 200%', maskPosition: `0 ${edge - height}px` },
        { maskImage, maskSize: '100% 200%', maskPosition: '0 0px' },
      ], { duration: 800, easing: 'cubic-bezier(.25,.15,.25,1)' });
    });
    observer.observe(node);
    return () => { observer.disconnect(); animation?.cancel(); };
  }, [visible]);
  return <div ref={ref}>{paragraphs.map((text, i) => <p key={i}>{text}</p>)}</div>;
}

function ScaleRange({ level, title, paragraphs, current }: {
  level: ConclusionLevel;
  title: string;
  paragraphs: string[];
  current: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const heading = (
    <>
      <span className={`cc-range__dot cc-fill--${level.tone}`} aria-hidden="true" />
      <span>{title}</span>
      <span className="cc-range__bounds">{rangeText(level.range)}</span>
    </>
  );
  const copy = <RangeCopy paragraphs={paragraphs} visible={current || open} />;
  const disclosure = { 'aria-expanded': open, 'aria-controls': id };
  return (
    <section className="cc-range">
      <h3 className="cc-range__title">
        {current || !paragraphs.length ? heading : (
          <button type="button" {...disclosure} onClick={() => setOpen(!open)}>
            {heading}
            <ArrowDownIcon aria-hidden="true" />
          </button>
        )}
      </h3>
      {current ? copy : (
        <div id={id} className={`cc-rest${open ? ' cc-rest--open' : ''}`} aria-hidden={!open}>
          <div className="cc-rest__inner">{copy}</div>
        </div>
      )}
    </section>
  );
}

function ScaleCard({ data, scale, onChart, previous }: { previous?: number; data: ConclusionData; scale: ConclusionScale; onChart?: () => void }) {
  const [meter, seen] = useRevealOnce<HTMLDivElement>();
  const current = useAnimatedScore(scale.score, seen);
  const display = Number.isInteger(scale.score) ? Math.round(current) : current;
  const pct = current / scale.max * 100;
  const bands = scale.leveled ? levelsOf(data, scale) : [];
  const ticks = scale.leveled ? (scale.ticks ?? data.ticks) : percentTicks(scale.max);
  const level = scale.leveled ? levelOf(data, scale.score, scale) : undefined;
  // Сначала диапазон клиента, затем остальные по возрастанию
  const order = level ? [level, ...bands.filter((l) => l.key !== level.key)] : [];
  const tone = bands.reduce((tone, band) => current >= band.from ? band.tone : tone, bands[0]?.tone);
  const texts = data.interpretation[scale.code] ?? {};
  return (
    <ConclusionPanel
      title={scale.name}
      id={`cc-scale-${scale.code}`}
      badge={(data.overview || data.blocks) && showsCode(data, scale) ? <span className="cc-badge">Шкала {scale.code}</span> : undefined}
    >
      <div className="cc-part">
      <div className="cc-scale">
        <p className="cc-scale__text">{sentence(scale.about)}</p>
        <div ref={meter} data-reveal={seen ? 'in' : 'out'} className={`cc-score cc-tone--${tone ?? 'accent'}${onChart ? ' cc-row' : ''}`}
          {...(onChart ? { role: 'button', tabIndex: 0, onClick: onChart,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onChart();
              }
            } } : {})}>
          <div className="cc-score__summary" aria-hidden="true">
            <strong>{fmt(display)}</strong>
            <span>{pointsWord(display)} из {fmt(scale.max)}</span>
            <span>{fmt(Math.round(pct * 10) / 10)}%</span>
          </div>
          <span className="visually-hidden">{fmt(scale.score)} {pointsWord(scale.score)} из {fmt(scale.max)}</span>
          <div className="cc-score__track" aria-hidden="true">
            {previous !== undefined && <b className="score-history" style={{ left: 100 * previous / scale.max + '%' }} />}
            {bands.map((band, i) => (
              <span key={band.key} className={`cc-fill--${band.tone}`}
                style={{ flexGrow: ((bands[i + 1]?.from ?? scale.max) - (i ? band.from : 0)) }} />
            ))}
            <i style={{ left: `${pct}%` }} />
          </div>
          <Axis kind="single" ticks={ticks} max={scale.max} percent={!scale.leveled} flat />
          {previous !== undefined && <p className="previous-score">В прошлый раз · {fmt(previous)} {pointsWord(previous)}</p>}
        </div>
      </div>
      {order.map((band, index) => (
        <ScaleRange key={band.key} level={band} current={index === 0}
          title={band.heading ?? (data.overview ? `${band.chip} показатель` : band.chip)}
          paragraphs={texts[band.key] ?? []} />
      ))}
      </div>
    </ConclusionPanel>
  );
}

interface TestConclusionProps {
  previous?: Record<string, number>;
  data: ConclusionData;
  form: string;
  /** Есть сохранённый бланк: между общей информацией и шкалами появляется кнопка «Посмотреть бланк тестирования» */
  onOpenBlank?: () => void;
  /** Заключение для клиента без служебных данных и действий специалиста */
  clientView?: boolean;
  report?: FeedNavigation & { result?: boolean };
}

export function TestConclusion({ data, form, previous, onOpenBlank, clientView, report }: TestConclusionProps) {
  const { info, scales } = data;
  const main = scales.filter((s) => s.group === 'main');
  const extra = scales.filter((s) => s.group === 'extra');
  // У дополнительных шкал может быть своя система диапазонов (у ИТО — «достоверно / не достоверно»)
  const extraData: ConclusionData = data.extra ? { ...data, ...data.extra } : data;

  const reportRoot = useRef<HTMLDivElement>(null);
  const scrollTo = (id: string, block: ScrollLogicalPosition = 'start') => {
    const target = reportRoot.current
      ? reportRoot.current.querySelector<HTMLElement>('#' + CSS.escape(id))
      : document.getElementById(id);
    const page = target?.closest<HTMLElement>('.test-settings__scroll');
    if (page && target && isWhiteBackground()) moveToPanel(page, target, block);
    else target?.scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block });
  };

  const overview = (
    <>
      {!clientView && (
        <FormPanel title="Общая информация" id="cc-info" className="task-settings__panel" diary>
          {() => (
            <ul className="ts-rows ts-info-rows">
              <TestInfoRow icon="calendar" label="Дата прохождения" value={info.date} />
              <TestInfoRow icon="history" label="Время прохождения" value={info.time} />
              <TestInfoRow icon="stopwatch-play" label="Длительность" value={info.duration} />
              <TestInfoRow icon="balloon" label="Возраст" value={info.age} />
              <TestInfoRow icon="clipboard" label="Форма бланка" value={form === 'Единая' ? '' : form} />
            </ul>
          )}
        </FormPanel>
      )}

      {!clientView && data.alert && (
        <p className="cc-alert" role="alert">
          <StatusIcon ok={false} />
          <span>{data.alert}</span>
        </p>
      )}

      {!clientView && <MaterialLinks onBlank={onOpenBlank} />}

    </>
  );

  const charts = (
    <PriorScores.Provider value={previous}>
      {data.summary &&
        (data.flat ? (
          <ScaleCharts data={data} title="Шкалы тестирования" id="cc-summary" scales={scales} axisEach onOpen={(c) => scrollTo(`cc-scale-${c}`)} />
        ) : (
          <ScaleBlock data={data} title="Шкалы тестирования" id="cc-summary" scales={scales} onOpen={(c) => scrollTo(`cc-scale-${c}`)} />
        ))}

      {data.blocks?.map((b) =>
        data.flat ? (
          <ScaleCharts
            key={b.key}
            data={data}
            title={b.title}
            id={`cc-block-${b.key}`}
            scales={scales.filter((s) => s.block === b.key)}
            legend
            axisEach={data.axisEach}
            sortable={b.key === 'main'}
            onOpen={(c) => scrollTo(`cc-scale-${c}`)}
          />
        ) : (
          <ScaleBlock
            key={b.key}
            data={data}
            title={b.title}
            id={`cc-block-${b.key}`}
            scales={scales.filter((s) => s.block === b.key)}
            legend
            onOpen={(c) => scrollTo(`cc-scale-${c}`)}
          />
        ),
      )}

      {data.overview && (
        <>
          <ScaleCharts data={data} title="Основные шкалы" id="cc-main" scales={main} legend sortable onOpen={(c) => scrollTo(`cc-scale-${c}`)} />
          {extra.length > 0 && (
            <ScaleCharts data={extraData} title="Дополнительные шкалы" id="cc-extra" scales={extra} validity onOpen={(c) => scrollTo(`cc-scale-${c}`)} />
          )}
        </>
      )}

    </PriorScores.Provider>
  );

  const details = (
    <>
      {data.blocks ? (
        // Карточки идут в порядке блоков: основная шкала блока и её дополнительные
        scales.map((s) => <ScaleCard key={s.code} previous={previous?.[s.code]} data={data} scale={s} onChart={s.block ? () => (data.flat ? scrollTo(`cc-bar-${s.code}`, 'center') : scrollTo(`cc-block-${s.block}`)) : undefined} />)
      ) : (
        <>
          {main.map((s) => (
            <ScaleCard key={s.code} previous={previous?.[s.code]} data={data} scale={s} onChart={data.overview || (data.summary && data.flat) ? () => scrollTo(`cc-bar-${s.code}`, 'center') : undefined} />
          ))}
          {extra.map((s) => (
            <ScaleCard key={s.code} previous={previous?.[s.code]} data={extraData} scale={s} onChart={data.overview || (data.summary && data.flat) ? () => scrollTo(`cc-bar-${s.code}`, 'center') : undefined} />
          ))}
        </>
      )}

      <p className="cc-note">
        Опросник — это диагностическая методика. Итоговые показатели описывают состояние человека на момент прохождения и не являются медицинским
        диагнозом.
      </p>
    </>
  );

  if (!report) return <>{overview}{charts}{details}</>;
  const sections: FeedSection[] = [['Обзор', Overview, overview]];
  if (data.summary || data.blocks?.length || data.overview) sections.push(['Шкалы', Chart, charts]);
  sections.push(['Заключение', Conclusion, details]);
  return (
    <div ref={reportRoot} className="test-report">
      <TestFeed {...report} phase={report.result ? 'Заключение' : 'Пример заключения'} sections={sections} />
    </div>
  );
}
