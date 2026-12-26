// Значки — Solar Icons (480 Design, CC BY 4.0), см. assets/icons/solar. Размер задаётся кеглем (1em), цвет — currentColor.
export { default as IconSliders } from '../../assets/icons/solar/tuning-2.svg?react';

import Topic from '../../assets/icons/solar/magnifier.svg?react';
import Approach from '../../assets/icons/solar/signpost-2.svg?react';
import Format from '../../assets/icons/solar/clipboard-list.svg?react';
import Time from '../../assets/icons/solar/clock-circle.svg?react';
import Chart from '../../assets/icons/solar/chart-2.svg?react';
import Stage from '../../assets/icons/solar/routing-3.svg?react';
import Place from '../../assets/icons/solar/map-point.svg?react';
import Frequency from '../../assets/icons/solar/history.svg?react';
import Goal from '../../assets/icons/solar/flag.svg?react';
import Author from '../../assets/icons/solar/pen-new-round.svg?react';
import Age from '../../assets/icons/solar/user-id.svg?react';

const icons: Record<string, typeof Topic> = {
  domain: Topic, approach: Approach, shape: Format, result: Chart, time: Time, difficulty: Chart, stage: Stage,
  questions: Format, form: Author, extra: Chart,
  place: Place, frequency: Frequency, goal: Goal, authorship: Author, age: Age,
};

export function LibraryFilterIcon({ facet }: { facet: string }) {
  const Icon = icons[facet];
  return Icon ? <Icon aria-hidden="true" /> : null;
}
