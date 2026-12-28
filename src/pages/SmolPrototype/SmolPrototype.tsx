import { useEffect, useRef, useState } from 'react';
import { conclusionFor } from '../../data/conclusions';
import { goBack, openPanel } from '../../router';
import { useBackHandler } from '../../utils/backHandler';
import { useLayer } from '../../utils/layer';
import { Icon, Paper } from './Icons';
import { AnswerSheet, Focus } from './Testing';
import { Report } from './Report';
import { blank, newRun, questionOrder, restoreRun, resultFor, saveRun, settings, test, total, type Run, type Update } from './model';
import './SmolPrototype.css';

const titles = {
  settings: 'Настройки теста',
  pass: 'Прохождение',
  blank: 'Бланк тестирования',
  example: 'Пример заключения',
  conclusion: 'Моё заключение',
};

function Settings({ run, update, count, saved }: { run: Run; update: Update; count: number; saved: boolean }) {
  const confirm = useRef<HTMLDialogElement>(null);
  const started = count > 0 || run.flags.includes(true);
  const start = () => {
    if (run.finished) return openPanel({ view: 'conclusion' });
    if (count === total) return openPanel({ view: 'blank' });
    if (run.auto && run.answers[run.order[run.position]] !== null) {
      update({ position: run.order.findIndex(id => run.answers[id] === null) });
    }
    openPanel({ view: 'pass' });
  };
  return (
    <>
      <div className="sm-scroll">
        <section className="sm-hero">
          <div className="sm-cover">
            <h2>{test.abbr} <span>Прототип</span></h2>
            <p>{test.title}</p>
          </div>
          <div className="sm-facts">
            <span><Icon name="form" />{total} вопрос</span>
            <span><Icon name="clock" />{settings.duration}</span>
            <span>{settings.age}</span>
          </div>
        </section>

        <div className="sm-docs">
          <button onClick={() => openPanel({ view: 'blank' })}>
            <Paper /><Icon name="up" /><span>Бланк<br />тестирования</span>
          </button>
          <button onClick={() => openPanel({ view: 'example' })}>
            <Paper chart /><Icon name="up" /><span>Пример<br />заключения</span>
          </button>
        </div>

        <section className="sm-options">
          <h2>Форма теста</h2>
          <div className="sm-tabs" role="group" aria-label="Форма теста">
            {settings.forms!.map((name, i) => (
              <button key={name} disabled={!!run.finished} aria-pressed={run.female === !!i}
                onClick={() => update({ female: !!i })}>{name}</button>
            ))}
          </div>
          <p>От формы зависят нормы для расчёта баллов.</p>
          <button role="switch" aria-checked={run.shuffle} disabled={started}
            onClick={() => update({ shuffle: !run.shuffle, order: questionOrder(!run.shuffle), position: 0 })}>
            <Icon name="shuffle" />Перемешать вопросы<i />
          </button>
          <button role="switch" aria-checked={run.auto} disabled={!!run.finished} onClick={() => update({ auto: !run.auto })}>
            <Icon name="auto" />Автопереход после ответа<i />
          </button>
          <button role="switch" aria-checked={run.large} onClick={() => update({ large: !run.large })}>
            <b>Аа</b>Крупный текст<i />
          </button>
        </section>

        <p className="sm-note" role="status">
          {saved ? 'Ответы хранятся только в этой вкладке.' : 'Хранилище недоступно. При выходе из прототипа ответы потеряются.'}
          {started && ' Чтобы сменить порядок вопросов, начните заново.'}
        </p>
        {started && (
          <button className="sm-reset" onClick={() => confirm.current?.showModal()}><Icon name="reset" /> Начать заново</button>
        )}
        <dialog ref={confirm} aria-labelledby="sm-reset-title">
          <h2 id="sm-reset-title">Начать заново?</h2>
          <p>Ответы, закладки и результат этого прохождения будут удалены.</p>
          <button className="sm-primary" onClick={() => confirm.current?.close()}>Отмена</button>
          <button className="sm-reset" onClick={() => {
            confirm.current?.close();
            update({ ...newRun(), female: run.female, auto: run.auto, large: run.large,
              shuffle: run.shuffle, order: questionOrder(run.shuffle) });
          }}>Удалить и начать заново</button>
        </dialog>
      </div>
      <footer>
        <button className="sm-primary" onClick={start}>
          {run.finished ? 'Моё заключение' : count === total ? 'Проверить ответы' : count ? `Продолжить · ${count} из ${total}` : 'Начать тест'}
          <Icon name="arrow" />
        </button>
      </footer>
    </>
  );
}

export default function SmolPrototype() {
  const { panel } = useLayer();
  const [run, setRun] = useState(restoreRun);
  const [saved, setSaved] = useState(true);
  const info = useRef<HTMLDialogElement>(null);
  const update: Update = changes => setRun(prev => ({ ...prev, ...(typeof changes === 'function' ? changes(prev) : changes) }));
  useEffect(() => { setSaved(saveRun(run)); }, [run]);
  const count = run.answers.filter(a => a !== null).length;
  const view = panel?.view ?? 'settings';
  const back = () => goBack('/tests/');
  useBackHandler(view !== 'settings', back);
  const testing = { run, update, count };
  const report = view === 'example' ? conclusionFor(test.id) : view === 'conclusion' && run.finished ? resultFor(run) : undefined;

  return (
    <div className="sm" data-large={run.large || undefined} data-view={view}>
      <header>
        <button aria-label="Назад" onClick={back}><Icon name="back" /></button>
        <h1>{titles[view]}</h1>
        {view === 'settings' ? (
          <button aria-label="О методике" onClick={() => info.current?.showModal()}><Icon name="info" /></button>
        ) : view === 'pass' ? (
          <button aria-label="Крупный текст" aria-pressed={run.large} onClick={() => update({ large: !run.large })}>Аа</button>
        ) : (
          <button aria-label="Печать" onClick={() => window.print()}><Icon name="print" /></button>
        )}
      </header>
      <dialog ref={info} aria-labelledby="sm-about-title">
        <h2 id="sm-about-title">О методике</h2>
        <p>СМОЛ — короткая версия опросника MMPI в адаптации В. П. Зайцева. Восемь основных шкал описывают особенности личности и эмоционального состояния. Три контрольные шкалы помогают оценить достоверность ответов.</p>
        <p>{blank.rules.join(' ')}</p>
        <p>Прототип предназначен для знакомства с методикой. Результат сам по себе не устанавливает диагноз.</p>
        <button className="sm-primary" onClick={() => info.current?.close()}>Понятно</button>
      </dialog>
      {view === 'settings' && <Settings {...testing} saved={saved} />}
      {view === 'pass' && <Focus {...testing} />}
      {view === 'blank' && <AnswerSheet {...testing} />}
      {report && <Report data={report} example={view === 'example'} female={view !== 'example' && run.female} />}
      {view === 'conclusion' && !report && <p className="sm-note">Результат не сохранился. Вернитесь к настройкам, чтобы пройти тест.</p>}
    </div>
  );
}
