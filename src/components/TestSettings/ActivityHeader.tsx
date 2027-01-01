import { BackButton } from '../Controls/Button';
import { NavigationRow } from '../ScreenHeader/ScreenHeader';
import './TestSettingsFeed.css';

export function ActivityHeader({ title = 'Заключение', subtitle, onBack }: { title?: string; subtitle: string; onBack: () => void }) {
  return (
    <NavigationRow className="test-feed__bar">
      <BackButton className="test-feed__back" onClick={onBack} />
      <div className="fp__who">
        <h1 className="test-feed__badge">{title}</h1>
        <span className="fp__subtitle">{subtitle}</span>
      </div>
    </NavigationRow>
  );
}
