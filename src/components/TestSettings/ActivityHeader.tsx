import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import './TestSettingsFeed.css';

export function ActivityHeader({ title = 'Заключение', subtitle, onBack }: { title?: string; subtitle: string; onBack: () => void }) {
  return (
    <header className="nav-row test-feed__bar">
      <button type="button" className="test-feed__back" aria-label="Назад" onClick={onBack}>
        <IconBack aria-hidden="true" />
      </button>
      <div className="fp__who">
        <h1 className="test-feed__badge">{title}</h1>
        <span className="fp__subtitle">{subtitle}</span>
      </div>
    </header>
  );
}
