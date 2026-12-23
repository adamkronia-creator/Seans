import IconBack from '../../assets/icons/solar/arrow-left.svg?react';
import './TestSettingsFeed.css';

export function ActivityHeader({ subtitle, onBack }: { subtitle: string; onBack: () => void }) {
  return (
    <header className="nav-row test-feed__bar">
      <button type="button" className="test-feed__back" aria-label="Назад" onClick={onBack}>
        <IconBack aria-hidden="true" />
      </button>
      <div className="fp__who">
        <h1 className="test-feed__badge">Заключение</h1>
        <span className="fp__subtitle">{subtitle}</span>
      </div>
    </header>
  );
}
