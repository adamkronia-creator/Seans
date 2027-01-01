import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { leaveUnavailableScreen } from '../router';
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
      <button type="button" onClick={leaveUnavailableScreen}>Назад</button>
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
      <button type="button" onClick={leaveUnavailableScreen}>Назад</button>
      {online && <button type="button" onClick={() => location.reload()}>Обновить</button>}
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
