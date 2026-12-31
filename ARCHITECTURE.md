# Карта «Сеанса»

Приложение на React 18 и TypeScript работает в браузере. В таблице пути указаны относительно `src/`. Начинай с нужной строки. Для поиска определения подойдёт, например, `rg -n 'function MessageMenu' src/pages/ChatPage`.

| Что меняется | С чего начать | Связанные данные и логика |
| --- | --- | --- |
| Запуск, глобальные стили | `main.tsx`, `App.tsx` | `utils/appearance.ts`, `data/sectionSettings.ts` |
| Маршруты и возврат | `router.ts`, `components/TabBar/` | `utils/backHandler.ts`, `utils/swipeBack.ts` |
| Список чатов, архив, папки | `pages/MessagesPage/`, `ArchivePage/`, `FoldersPage/`, `FolderPage/` | `data/chatStore.ts`, `data/folders.ts` |
| Переписка и меню | `pages/ChatPage/ChatPage.tsx`, `MessageMenu.tsx`, `components/MessageBubble/` | `data/messages.ts`, `data/chatSession.ts`, `data/chatTabs.ts` |
| Поле сообщения, клавиатура | `components/MessageInput/MessageInput.tsx`, `composerViewport.ts` | `emojiEditing.ts`, `utils/insertEmoji.ts` |
| Эмодзи | В `components/MessageInput/` см. `EmojiPanel.tsx`, `EmojiButton.tsx`, `EmojiRenderer.tsx`, `PackManager.tsx`, `emojiSearch.ts` | В `data/` см. `customEmoji.ts`, `emojiPacks.ts`, `webpEmoji.ts`, `emojiTopics.ts`. Изображения в `public/packs/` от корня проекта |
| Группы, каналы, приглашения | `pages/GroupPages/`, `components/GroupUi/LinkTools.tsx` | `data/groups.ts`, `data/comments.ts` |
| Профиль, контакты, фото | `pages/ProfilePage/`, `ContactPage/`, `PersonProfilePage/`, `PhotosPage/` | `data/profile.ts`, `data/contacts.ts`, `data/photoDb.ts` |
| Библиотека и фильтры | `pages/LibraryPage/`, `components/LibraryFilters/` | `data/libraryQuery.ts`, `data/libraryMeta.ts`, `utils/searchIndex.ts` |
| Бланки и задания | В `components/TestSettings/` см. `TestBlank.tsx`, `TaskForm.tsx`, `TaskFields.tsx` | `data/taskValues.ts`, `data/taskContent.ts`, `data/testBlank.ts` |
| Результаты и дневники | `components/ChatTests/`, `components/ChatCase/` | `data/clientStore.ts`, `data/taskJournal.ts`, `data/journalStorage.ts` |
| Шкалы и заключения | `data/testScoring.ts`, отдельные `*Scoring.ts` | `data/conclusions.ts`, [источники и границы интерпретации](docs/test-interpretations.md) |

## Связи, которые легко пропустить

- Маршрут читается из хеша URL. Для переходов используй `navigate`, для возврата — `goBack`. Временные окна могут регистрировать `guardBack`. Проверяй аппаратную кнопку возврата и Escape.
- Переписки и разовые результаты привязаны к вкладке. Постоянные назначения и записи журнала переживают перезагрузку. При изменении сохранения проверь чтение старых данных и конфликт двух вкладок. Фотографии хранятся в IndexedDB.
- Vite собирает сайт с относительным базовым путём. `utils/materialArt.ts` находит обложки по шаблонам. Для наборов эмодзи важны идентификаторы и селекторы варианта Unicode в старых сообщениях.
- Браузерные проверки используют `scripts/browser_server.py`. Часть проверок Node собирает TypeScript через `scripts/load-test-module.mjs`. Видеообзор имеет отдельную [инструкцию](scripts/tour/README.md).
