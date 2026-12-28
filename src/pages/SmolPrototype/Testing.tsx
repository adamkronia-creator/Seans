import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SMOL_ANSWERS } from '../../data/testBlank';
import { openPanel } from '../../router';
import { Icon } from './Icons';
import { blank, settings, total, type Run, type Update } from './model';

interface Props {
  run: Run;
  count: number;
  update: Update;
}

function Bookmark({ run, update, id }: Pick<Props, 'run' | 'update'> & { id: number }) {
  return (
    <button className="sm-flag" aria-label="Закладка" aria-pressed={run.flags[id]} disabled={!!run.finished}
      onClick={() => update(prev => ({ flags: prev.flags.map((flag, i) => i === id ? !flag : flag) }))}>
      <Icon name="mark" />
    </button>
  );
}

function Choices({ value, select, disabled }: { value: number | null; select: (a: number) => void; disabled?: boolean }) {
  return (
    <div className="sm-choices">
      {SMOL_ANSWERS.map((name, i) => (
        <button key={i} aria-pressed={value === i} disabled={disabled} onClick={() => select(i)}>
          <Icon name={i ? 'close' : 'check'} />{name}
        </button>
      ))}
    </div>
  );
}

function answer(run: Run, id: number, a: number) {
  return {
    started: run.started || Date.now(),
    answers: run.answers.map((prev, i) => i === id ? a : prev),
  };
}

function Progress({ count }: { count: number }) {
  return (
    <div className="sm-progress" role="progressbar" aria-label="Дано ответов" aria-valuenow={count} aria-valuemax={total}>
      <div style={{ width: count / total * 100 + '%' }} />
    </div>
  );
}

const review = () => openPanel({ view: 'blank' }, true);

export function Focus({ run, count, update }: Props) {
  const pos = run.position;
  const id = run.order[pos];
  const prompt = blank.questions[id].prompt;
  const [moving, setMoving] = useState(false);
  const question = useRef<HTMLElement>(null);
  useLayoutEffect(() => { question.current?.scrollTo(0, 0); }, [pos]);
  const timer = useRef<number>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const select = (a: number) => {
    if (moving) return;
    const change = answer(run, id, a);
    update(change);
    if (!run.auto) return;
    setMoving(true);
    timer.current = window.setTimeout(() => {
      setMoving(false);
      const next = run.order.findIndex((key, i) => i > pos && change.answers[key] === null);
      if (next === -1) review();
      else update({ position: next });
    }, 220);
  };
  return (
    <div className="sm-focus sm-scroll">
      <div className="sm-pass-nav">
        <strong>{count} из {total}</strong>
        <button disabled={moving} onClick={review}><Icon name="form" /> Бланк</button>
      </div>
      <Progress count={count} />
      <section ref={question} className="sm-question">
        <div className="sm-line">
          Утверждение {pos + 1}
          <Bookmark run={run} update={update} id={id} />
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2 key={pos} className={prompt.length > 100 ? 'sm-long' : undefined}>{prompt}</h2>
        </div>
        <div className="sm-sea" aria-hidden="true" />
      </section>
      <p>Верно ли это по отношению к вам?</p>
      <Choices value={run.answers[id]} select={select} disabled={moving} />
      <div className="sm-pass-nav">
        <button disabled={!pos || moving} onClick={() => update({ position: pos - 1 })}>
          <Icon name="back" /> Назад
        </button>
        <button disabled={moving} onClick={() => {
          if (pos === total - 1 || count === total) review();
          else update({ position: pos + 1 });
        }}>
          {pos === total - 1 || count === total ? 'К проверке' : run.answers[id] === null ? 'Пропустить' : 'Далее'}
          <Icon name="next" />
        </button>
      </div>
    </div>
  );
}

export function AnswerSheet({ run, count, update }: Props) {
  const [filter, setFilter] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDialogElement>(null);
  const jump = (pos: number) => {
    setFilter(0);
    map.current?.close();
    requestAnimationFrame(() => {
      const row = scroll.current?.querySelectorAll('section')[pos];
      row?.scrollIntoView({ block: 'center' });
      row?.focus({ preventScroll: true });
    });
  };
  const flagged = run.flags.filter(Boolean).length;
  const done = count === total;
  const focus = (position: number) => {
    update({ position });
    openPanel({ view: 'pass' }, true);
  };
  const submit = () => {
    if (!done) return;
    if (!run.finished) update({ finished: Date.now() });
    openPanel({ view: 'conclusion' }, true);
  };
  return (
    <>
      <div className="sm-summary">
        <div className="sm-line">
          <strong>Заполнено {count} из {total}</strong>
          <button className="sm-map-open" onClick={() => map.current?.showModal()}>
            <Icon name="grid" />Карта ответов
          </button>
        </div>
        <dialog ref={map} className="sm-map" aria-labelledby="sm-map-title">
          <div className="sm-line">
            <h2 id="sm-map-title">Карта ответов</h2>
            <button aria-label="Закрыть" onClick={() => map.current?.close()}><Icon name="close" /></button>
          </div>
          <p>Цветом отмечены ответы, точкой — закладки. Выберите номер, чтобы перейти к вопросу.</p>
          <div className="sm-grid">
            {run.order.map((id, i) => {
              const value = run.answers[id];
              return (
                <button key={id} onClick={() => jump(i)} data-filled={value !== null || undefined}
                  data-marked={run.flags[id] || undefined}
                  aria-label={`${i + 1}. ${value === null ? 'Без ответа' : SMOL_ANSWERS[value]}${run.flags[id] ? ', закладка' : ''}`}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </dialog>
        <Progress count={count} />
        <div className="sm-tabs" role="group" aria-label="Показать вопросы">
          {['Все', `Без ответа · ${total - count}`, `Закладки · ${flagged}`].map((label, i) => (
            <button key={i} aria-pressed={filter === i} onClick={() => {
              setFilter(i);
              scroll.current?.scrollTo(0, 0);
            }}>{label}</button>
          ))}
        </div>
      </div>
      <div className="sm-scroll sm-sheet" ref={scroll}>
        <h2 className="sm-print">СМОЛ · Бланк тестирования · {settings.forms![+run.female]} форма</h2>
        <p>{blank.rules.join(' ')}</p>
        {run.order.map((id, i) => (
          <section key={id} tabIndex={-1} aria-label={`Утверждение ${i + 1}`}
            hidden={filter === 1 ? run.answers[id] !== null : filter === 2 && !run.flags[id]}>
            <div className="sm-line">
              <strong>{i + 1}.</strong>
              <p>{blank.questions[id].prompt}</p>
              <Bookmark run={run} update={update} id={id} />
            </div>
            <Choices value={run.answers[id]} disabled={!!run.finished} select={a => update(prev => answer(prev, id, a))} />
          </section>
        ))}
        {((filter === 1 && done) || (filter === 2 && !flagged)) && (
          <p role="status">{filter === 1 ? 'Вы ответили на все вопросы.' : 'Закладок пока нет. Нажмите на значок рядом с вопросом, чтобы вернуться к нему позже.'}</p>
        )}
      </div>
      <footer>
        {done ? (
          <button className="sm-primary" onClick={submit}>
            {run.finished ? 'Моё заключение' : 'Завершить тест'} <Icon name="arrow" />
          </button>
        ) : (
          <button className="sm-primary" onClick={() => focus(run.order.findIndex(id => run.answers[id] === null))}>
            {count ? 'К первому пропуску' : 'Отвечать по одному'} <Icon name="arrow" />
          </button>
        )}
      </footer>
    </>
  );
}
