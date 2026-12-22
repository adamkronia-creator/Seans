import type { CSSProperties } from 'react';
import type { TaskInfo } from '../../data/selfTask';
import { plural, valuesFilled, type TaskValues } from '../../data/taskValues';
import './SmerResult.css';

function ResultAnswer({ text }: { text?: string }) {
  return text?.trim()
    ? <p className="smer-result__answer">{text}</p>
    : <p className="smer-result__empty">Не заполнено</p>;
}

function DiaryRecord({ value, title }: { value: TaskValues; title?: string }) {
  const emotions = (value.list.emotions ?? [])
    .map((emotion, index) => ({ name: emotion.trim(), score: value.listRatings?.emotions?.[index], number: index + 1 }))
    .filter(({ name, score }) => name || score != null);
  const strength = value.percent.power;
  return (
    <article className="smer-result__card">
      {title && <h2 className="smer-result__title">{title}</h2>}
      <dl className="smer-result__answers">
        <div>
          <dt>Событие</dt>
          <dd><ResultAnswer text={value.text.situation} /></dd>
        </div>
        <div>
          <dt>Мысли</dt>
          <dd><ResultAnswer text={value.text.thought} /></dd>
        </div>
        <div>
          <dt>Эмоции</dt>
          <dd>
            {emotions.length > 0 ? (
              <ul className="smer-result__emotions">
                {emotions.map(({ name, score, number }) => (
                  <li key={number}>
                    {name || `Эмоция ${number}`}{score != null && <strong className="smer-result__emotion-score">{score}/10</strong>}
                  </li>
                ))}
              </ul>
            ) : <ResultAnswer />}
            {strength !== undefined && (
              <div className="smer-result__strength">
                <div className="smer-result__strength-label">
                  <span>Сила эмоции</span>
                  <strong>{strength}%</strong>
                </div>
                <div className="smer-result__track" role="meter" aria-label="Сила эмоции"
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={strength} aria-valuetext={`${strength}%`}
                  style={{ '--strength': `${strength}%` } as CSSProperties} />
              </div>
            )}
          </dd>
        </div>
        <div>
          <dt>Реакции</dt>
          <dd><ResultAnswer text={value.text.reaction} /></dd>
        </div>
      </dl>
    </article>
  );
}

export function SmerResult({ info, values, record }: { info: TaskInfo; values: TaskValues; record?: number }) {
  const entries = (values.entries.records ?? [])
    .map((value, index) => ({ value, number: index + 1 }))
    .filter(({ value }) => valuesFilled(value));
  const title = record ? `Запись №${record}` : entries.length === 1 ? 'Запись дневника' : 'Записи дневника';
  return (
    <>
      <section className="smer-result__card smer-result__overview">
        <div className="smer-result__overview-head">
          <h2 className="smer-result__title">{title}</h2>
          {!record && entries.length > 1 && (
            <span className="smer-result__count">
              {entries.length} {plural(entries.length, ['запись', 'записи', 'записей'])}
            </span>
          )}
        </div>
        <dl className="smer-result__meta">
          <div><dt>Дата</dt><dd>{info.date}</dd></div>
          <div><dt>Время</dt><dd>{info.time}</dd></div>
          <div><dt>Длительность</dt><dd>{info.duration}</dd></div>
          {info.age && <div><dt>Возраст</dt><dd>{info.age}</dd></div>}
        </dl>
      </section>
      {entries.map(({ value, number }) => (
        <DiaryRecord key={number} value={value} title={entries.length > 1 ? `Запись №${number}` : undefined} />
      ))}
      {entries.length === 0 && <p className="smer-result__card smer-result__empty">В дневнике пока нет заполненных записей.</p>}
    </>
  );
}
