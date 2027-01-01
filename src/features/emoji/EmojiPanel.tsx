import { Component, type ComponentProps } from 'react';
import { EmojiPanel as Picker } from './Picker';

// Основная сетка приезжает вместе с экраном, которому она нужна. Даже первое
// открытие в уже загруженном чате не зависит от сети. Поиск и плеер остаются
// отдельными модулями. Ошибку самой панели обрабатываем внутри её области.
export class EmojiPanel extends Component<ComponentProps<typeof Picker>, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return <Picker {...this.props} />;
    return (
      <div className="emoji-panel emoji-panel--error">
        <span role="alert">Не удалось открыть эмодзи</span>
        <button type="button" className="pack-link" onClick={() => this.setState({ failed: false })}>
          Повторить
        </button>
        {this.props.onClose && <button type="button" className="pack-link" onClick={this.props.onClose}>Закрыть</button>}
      </div>
    );
  }
}
