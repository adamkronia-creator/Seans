import { Component, Suspense, useEffect, type ReactNode } from 'react';
import { goBack } from '../router';
import { registerOffline } from './offline';

function Ready() {
  useEffect(registerOffline, []);
  return null;
}

// Если раздел ещё не был открыт онлайн, предыдущий экран и черновик остаются смонтированы.
export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return (
      <main className="app__content screen-error" role="alert">
        <p>{navigator.onLine ? 'Не удалось открыть раздел' : 'Для первого открытия раздела нужен интернет'}</p>
        <button type="button" onClick={() => goBack()}>Назад</button>
        <button type="button" onClick={() => location.reload()}>Обновить</button>
      </main>
    );
    return <Suspense fallback={<main className="app__content" aria-busy="true" />}>{this.props.children}<Ready /></Suspense>;
  }
}
