# Карта «Сеанса»

Приложение на React 18 и TypeScript работает в браузере. В таблице пути указаны относительно `src/`. Начинай с нужной строки. Для поиска определения подойдёт, например, `rg -n 'function MessageMenu' src/pages/ChatPage`.

| Что меняется | С чего начать | Связанные данные и логика |
| --- | --- | --- |
| Запуск, глобальные стили | `boot.ts`, `main.tsx`, `App.tsx` | `utils/appearance.ts`, `data/sectionSettings.ts` |
| Предупреждение о деморежиме, восстановление истории и черновиков | `app/DemoNotice.tsx`, `boot.ts` | `shared/storage/sessionVault.ts`, `data/chatSession.ts` |
| Маршруты и возврат | `router.ts`, `components/TabBar/` | `utils/backHandler.ts`, `utils/swipeBack.ts` |
| Список чатов, архив, папки | `pages/MessagesPage/`, `ArchivePage/`, `FoldersPage/`, `FolderPage/` | `data/chatStore.ts`, `data/folders.ts` |
| Переписка и меню | `pages/ChatPage/ChatPage.tsx`, `MessageMenu.tsx`, `components/MessageBubble/` | `data/messages.ts`, `data/chatSession.ts`, `data/chatTabs.ts` |
| Поле сообщения, клавиатура | `components/MessageInput/MessageInput.tsx`, `composerViewport.ts` | `emojiEditing.ts`, `utils/insertEmoji.ts` |
| Эмодзи | В `features/emoji/` см. `Picker.tsx`, `EmojiList.tsx`, `EmojiGrid.tsx`, `EmojiRenderer.tsx`, `frames.worker.ts` и `search.worker.ts` | В `data/` см. `customEmoji.ts`, `emojiPacks.ts`, `clovlets.ts`, `emojiTopics.ts`. Изображения в `public/packs/` от корня проекта |
| Группы, каналы, приглашения | `pages/GroupPages/`, `components/GroupUi/LinkTools.tsx` | `data/groups.ts`, `data/comments.ts` |
| Профиль, контакты, фото | `pages/ProfilePage/`, `ContactPage/`, `PersonProfilePage/`, `PhotosPage/` | `data/profile.ts`, `data/contacts.ts`, `data/photoDb.ts` |
| Библиотека и фильтры | `pages/LibraryPage/`, `components/LibraryFilters/` | `data/libraryQuery.ts`, `data/libraryMeta.ts`, `utils/searchIndex.ts` |
| Бланки и задания | В `components/TestSettings/` см. `TestBlank.tsx`, `TaskForm.tsx`, `TaskFields.tsx` | `data/taskValues.ts`, `data/taskContent.ts`, `content/tasks/`, `data/testBlank.ts` |
| Результаты и дневники | `components/ChatTests/`, `components/ChatCase/` | `data/clientStore.ts`, `data/taskJournal.ts`, `data/journalStorage.ts` |
| Шкалы и заключения | `data/testScoring.ts`, отдельные `*Scoring.ts` | `data/conclusions.ts`, `content/interpretations/`, [источники и границы интерпретации](docs/test-interpretations.md) |

## Связи, которые легко пропустить

- `boot.ts` восстанавливает большие записи вкладки до загрузки `main.tsx`. Синхронный журнал обслуживают `data/chatSession.ts` и `shared/storage/sessionVault.ts`.
- `scripts/media.mjs` формирует версии WebP для сетки и списка чатов. За пользовательские загрузки отвечают `components/CropSheet/` и `utils/imageResize.ts`.
- `scripts/offline.mjs` добавляет к `src/app/service-worker.js` список публичных ресурсов сборки. В Cache Storage можно класть только файлы из этого списка.

- Профиль использует стили из `TestDocument.css` и `FormPanel.css`. При разделении модулей проверяй первый вход и редактор в новом документе через `scripts/test-profile-start.py`.
- Сетка эмодзи входит в модуль экрана, чтобы первое открытие в загруженном чате работало без сети. Поиск и плеер загружаются отдельно. У закреплённой панели высоту задаёт клавиатура, поэтому `contain: size` отделяет расчёт сетки от ввода текста. Проверка — `scripts/test-interface-motion.py`.
- За ожидание раздела и возврат при ошибке отвечают `app/ScreenBoundary.tsx` и `router.ts`. При смене сборки ручное обновление запрашивает новый HTML. Сценарий с недоступным модулем и отключением сети проверяет `scripts/test-screen-recovery.py`.
- Маршрут читается из хеша URL. Для переходов используй `navigate`, для возврата — `goBack`. Временные окна могут регистрировать `guardBack`. Проверяй аппаратную кнопку возврата и Escape.
- Доставка между устройствами отсутствует. У нового исходящего сообщения статус `local`. Старые отметки доставки не показываются. При ошибке восстановления большой записи сохраняй исходную ссылку до явного сброса.
- Личные переписки и разовые результаты привязаны к вкладке. Сообщения в группах и каналах живут до обновления страницы. Постоянные назначения и записи журнала переживают перезагрузку. При изменении сохранения проверь чтение старых данных и конфликт двух вкладок. Фотографии хранятся в IndexedDB.
- Vite собирает сайт с относительным базовым путём. `utils/materialArt.ts` находит обложки по шаблонам. Для наборов эмодзи важны идентификаторы и селекторы варианта Unicode в старых сообщениях.
- Браузерные проверки используют `scripts/browser_server.py`. Часть проверок Node собирает TypeScript через `scripts/load-test-module.mjs`. Видеообзор имеет отдельную [инструкцию](scripts/tour/README.md).
