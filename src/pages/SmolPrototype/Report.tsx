import { useState } from 'react';
import { levelOf, type ConclusionData, type ConclusionScale } from '../../data/conclusions';
import { Icon } from './Icons';
import { settings } from './model';

interface ReportProps {
  data: ConclusionData;
  female: boolean;
  example: boolean;
}

function Profile({ data }: Pick<ReportProps, 'data'>) {
  const [code, setCode] = useState(() => data.scales.reduce((a, b) => b.group === 'main' && b.score > a.score ? b : a).code);
  const selected = data.scales.find(s => s.code === code)!;
  const scales = data.scales.filter(s => s.group === selected.group);
  const x = (i: number) => 100 * (i + 0.5) / scales.length;
  const y = (score: number) => 100 * (1 - score / data.max);
  const level = levelOf(data, selected.score);
  const explain = data.validity?.ok || selected.group === 'extra';
  return (
    <section className="sm-profile">
      <h2>Профиль личности</h2>
      <div className="sm-tabs" role="group" aria-label="Шкалы">
        {(['main', 'extra'] as const).map(group => (
          <button key={group} aria-pressed={selected.group === group} onClick={() => setCode(data.scales.find(s => s.group === group)!.code)}>
            {group === 'main' ? 'Основные' : 'Контрольные'}
          </button>
        ))}
      </div>
      <div className="sm-chart" role="group" aria-label="Баллы по шкалам">
        {data.ticks.map(value => (
          <span key={value} style={{ top: y(value) + '%' }}>{value}</span>
        ))}
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          <rect y={y(70)} width="100" height={y(40) - y(70)} fill="#d9f4ed" />
          <polyline key={selected.group} points={scales.map((s, i) => x(i) + ',' + y(s.score)).join(' ')}
            fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {scales.map(s => (
          <button key={s.code} aria-pressed={s === selected} aria-label={`${s.name}, ${s.score} Т-баллов`} onClick={() => setCode(s.code)}>
            <i style={{ top: y(s.score) + '%' }} /><span><b>{s.score}</b>{s.code}</span>
          </button>
        ))}
      </div>
      <p className="sm-legend">Средний диапазон · 40–69 Т-баллов</p>
      <div className="sm-scale" key={selected.code} aria-live="polite">
        <div className="sm-line">
          <h2>{selected.name} ({selected.code})</h2>
          <strong>{selected.score} Т</strong>
        </div>
        <span>{level.legend} показатель</span>
        <p>{selected.about}</p>
        {explain && (
          <details>
            <summary>Как понимать результат</summary>
            {data.interpretation[selected.code][level.key].map(text => <p key={text}>{text}</p>)}
          </details>
        )}
      </div>
    </section>
  );
}

function ScaleRow({ scale }: { scale: ConclusionScale }) {
  return <tr><td>{scale.code}</td><td>{scale.name}</td><td>{scale.score} Т</td></tr>;
}

export function Report({ data, female, example }: ReportProps) {
  const { info, validity } = data;
  return (
    <div className="sm-scroll sm-report">
      <div className="sm-report-head">
        <h2>СМОЛ · {example ? 'Пример' : 'Результат'}</h2>
        <p>{example ? 'Условные данные · ' : ''}{settings.forms![+female]} форма</p>
        <p>{info.date} · {info.time} · {info.duration}</p>
      </div>
      <div className="sm-validity" data-caution={!validity?.ok || undefined}>
        <Icon name={validity?.ok ? 'shield' : 'info'} /><p>{validity?.text}</p>
      </div>
      <Profile data={data} />
      {example && (
        <section>
          <h2>Комментарий психолога</h2>
          <p>В этом примере выделяются три шкалы — Pd (79 Т), Ma (73 Т) и D (71 Т). Стоит обсудить, как человек справляется с ограничениями и как меняются его настроение и темп жизни.</p>
          <p>На встрече я бы спросил, в каких ситуациях решения приходится принимать быстро и как человек оценивает их позже. Это поможет сопоставить профиль с конкретными событиями.</p>
        </section>
      )}
      <section>
        <h2>Все шкалы</h2>
        <table>
          <tbody>{data.scales.map(s => <ScaleRow key={s.code} scale={s} />)}</tbody>
        </table>
      </section>
      <p className="sm-note">Названия шкал — термины методики. Для выводов о состоянии человека нужна беседа со специалистом. Сам по себе тест не устанавливает диагноз.</p>
    </div>
  );
}
