import { Button } from '../components/Controls/Button';
import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { leaveUnavailableScreen } from '../router';
import type { TabId } from '../components/TabBar/TabBar';
import { registerOffline } from './offline';

function Ready() {
  useEffect(registerOffline, []);
  return null;
}

function Loading({ profile }: { profile: boolean }) {
  return (
    <main className="app__content screen-loading">
      <div role="status" aria-busy="true">
        {profile && <div className="screen-loading__portrait" aria-hidden="true"><i /><i /><i /></div>}
        {profile ? 'Загрузка профиля…' : 'Загрузка раздела…'}
      </div>
      <Button onClick={leaveUnavailableScreen}>Назад</Button>
    </main>
  );
}

// Нижняя панель остаётся смонтированной и доступной даже при долгом ожидании.
// Каталоги используют ту же геометрию, что и при первом запуске приложения.
export function TabLoading({ tab }: { tab: TabId }) {
  if (tab !== 'tasks' && tab !== 'tests') return <Loading profile={tab === 'profile'} />;
  return (
    <main className="app__content screen-loading screen-loading--catalog" data-start-tab={tab}>
      <div className="startup__bar">
        <Button onClick={leaveUnavailableScreen}>Назад</Button>
        <span role="status">{tab === 'tests' ? 'Диагностика' : 'Практика'}</span>
      </div>
      <div className="startup__search" />
      <div className="startup__tabs" />
      {[0, 1, 2].map(key => <div key={key} className="startup__row" aria-hidden="true"><i /><i /><i /></div>)}
    </main>
  );
}

function Failed() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    // При ошибке первого раздела Ready ещё не монтировался.
    registerOffline();
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return (
    <main className="app__content screen-error">
      <p role="alert">{online ? 'Не удалось открыть раздел' : 'Для первого открытия раздела нужен интернет'}</p>
      <Button onClick={leaveUnavailableScreen}>Назад</Button>
      {online && <Button onClick={() => location.reload()}>Обновить</Button>}
    </main>
  );
}

// Ошибка одного слоя не должна размонтировать предыдущий экран и его черновик.
export class ScreenBoundary extends Component<{ children: ReactNode; profile: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <Failed />;
    return (
      <Suspense fallback={<Loading profile={this.props.profile} />}>
        {this.props.children}
        <Ready />
      </Suspense>
    );
  }
}
