import { isWhiteBackground } from '../../utils/appearance';
import { LIBRARY, WHITE_TESTS, setFavorites, setPinned, useFavorites, usePinned } from '../../data/library';
import { navigate } from '../../router';
import { LibraryPage } from '../LibraryPage/LibraryPage';

/** Раздел «Психологические тесты»: библиотека всех тестов приложения */
export function TestsPage() {
  return (
    <LibraryPage
      kind="test"
      chatLike
      title="Диагностика"
      searchPlaceholder="Поиск по тестам"
      items={isWhiteBackground() ? WHITE_TESTS : LIBRARY}
      favorites={useFavorites()}
      pinned={usePinned()}
      onSetFavorites={setFavorites}
      onSetPinned={setPinned}
      onOpen={(t) => navigate(`/tests/${t.id}`)}
      labels={{ all: 'Все тесты', filters: 'Фильтр тестов', noun: ['тест', 'теста', 'тестов'], everywhere: 'Искать во всех тестах' }}
    />
  );
}
