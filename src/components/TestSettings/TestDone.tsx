import { OutcomeArt, ScoreCount } from './TestOutcome';
import type { ConclusionData } from '../../data/conclusions';
import type { LibraryTest } from '../../data/library';
import type { Completion } from '../../data/resultMode';
import { ClientDone } from './ClientParts';
import { TestConclusion } from './TestConclusion';

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

export function TestDone({ material, result, completionText, data, preview, previous }: Completion & {
  material?: LibraryTest;
  data?: ConclusionData;
  preview?: boolean;
  previous?: Record<string, number>;
}) {
  if (result === 'custom' && completionText?.trim()) {
    return (
      <ClientDone material={material} art={!material && <OutcomeArt mode="custom" />} title="Тест завершён" handover={false}>
        <p className="tp__completion-text">{completionText}</p>
      </ClientDone>
    );
  }

  return (
    <>
      <ClientDone material={material} art={!material && <OutcomeArt mode={result === 'custom' ? 'thanks' : result} />} title="Спасибо за прохождение теста!" handover={false}>
        {preview && (result === 'score' || result === 'full') && <p className="tp__done-text">Пример результата</p>}
        {result === 'score' && data && (
          <div className="tp__sample">
            <ul className="tp__sample-list">
              {data.scales.map((scale) => (
                <li key={scale.code} className="tp__sample-row">
                  <span className="tp__sample-name">{scale.name}</span>
                  <span className="tp__sample-score">
                    <ScoreCount score={scale.score} /> <span className="tp__sample-max">из {fmt(scale.max)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ClientDone>
      {result === 'full' && data && <TestConclusion previous={previous} data={data} form="" clientView />}
    </>
  );
}
