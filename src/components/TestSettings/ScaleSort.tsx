import { Button } from '../Controls/Button';
/** Порядок полос в блоке «Основные шкалы»: как в тесте, от большего к меньшему, от меньшего к большему */
export type ScaleOrder = 'none' | 'desc' | 'asc';

/** Каждое нажатие — следующий порядок по кругу: как в тесте → по убыванию → по возрастанию → как в тесте */
const NEXT: Record<ScaleOrder, ScaleOrder> = { none: 'desc', desc: 'asc', asc: 'none' };

const LABEL: Record<ScaleOrder, string> = { none: 'Сортировка', desc: 'По убыванию', asc: 'По возрастанию' };

/** Полная подпись для экранной читалки: что сейчас и что будет после нажатия */
const ARIA: Record<ScaleOrder, string> = {
  none: 'Порядок шкал: как в тесте. Нажмите, чтобы отсортировать от большего к меньшему',
  desc: 'Порядок шкал: от большего к меньшему. Нажмите, чтобы отсортировать от меньшего к большему',
  asc: 'Порядок шкал: от меньшего к большему. Нажмите, чтобы вернуть порядок теста',
};

/** Кнопка в заголовке блока шкал: показывает порядок сейчас и переключает его; когда порядок выбран, подсвечена */
export function ScaleSortButton({ order, onChange }: { order: ScaleOrder; onChange: (next: ScaleOrder) => void }) {
  return (
    <Button className={`cc-sort${order === 'none' ? '' : ' cc-sort--on'}`} aria-label={ARIA[order]} onClick={() => onChange(NEXT[order])}>
      {LABEL[order]}
    </Button>
  );
}
