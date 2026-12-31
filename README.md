# Сеанс

Мобильный веб-прототип психологического мессенджера на React, TypeScript и Vite. Для демонстрации используются тестовые данные.

## Запуск

В GitHub Actions используется Node.js 22. Из корня репозитория выполните

```sh
npm ci
npm run dev
```

Откройте адрес из консоли в браузере. Для проверки мобильного интерфейса переключитесь в режим эмуляции телефона.

## Где искать

- [Карта кода](ARCHITECTURE.md) связывает экраны с компонентами и данными.
- [Дизайн-система](DESIGN_SYSTEM.md) описывает цвета, размеры и [правила отступов](DESIGN_SYSTEM.md#правила-отступов).
- [Нижние панели](docs/bottom-sheets.md) помогают выбрать компонент для действия, формы или редактора.
- [Интерпретации шкал](docs/test-interpretations.md) содержат источники и ограничения.
- [Видеообзор](docs/seans-tour.mp4) и [презентация](docs/Seans-20.pdf) показывают интерфейс. [Сборка обзора](scripts/tour/README.md) выполняется отдельно от приложения.
- [Заметки прежних итераций](https://github.com/adamkronia-creator/Seans/blob/8dde740d9a70f9b9a9bd899f80e2b2fe37378f71/README.md) сохранены в истории Git. Описания старых экранов могут отличаться от текущей версии.

## Данные

Переписки и разовые результаты сохраняются в текущей вкладке. Постоянные задания и дневники хранятся в браузере отдельно для каждого назначения и номера записи. При конфликте с другой вкладкой скопируйте свои правки перед обновлением страницы. Для ручных проверок используйте отдельный профиль браузера с тестовыми данными.

## Проверка изменений

```sh
npm test
npm run check:spacing
npm run build
```

Для браузерных сценариев нужен Python с Playwright и Chromium. В CI используется Python 3.12. Локально установите зависимости в виртуальном окружении.

```sh
python -m pip install playwright==1.56.0
python -m playwright install chromium
python scripts/test-result-storage.py
```

Сценарии сами запускают локальный сервер из `dist/`. После изменения исходников соберите приложение заново. Для точечной проверки выберите соответствующий файл в `scripts/`.

| Область | Проверки |
| --- | --- |
| Переписка, история, архив | `test-chat-navigation.py`, `test-chat-case.py`, `test-archive-pull.py` |
| Ввод и эмодзи | `test-message-input.py`, `test-emoji-packs.py` |
| Тема, геометрия, панели | `test-night-theme.py`, `test-layout-grid.py`, `test-sheets.py` |
| Загрузка и переходы | `test-first-paint.py`, `test-route-history.py`, `test-document-motion.py` |
| Библиотека и поиск | `test-collection-chips.py`, `test-search-fields.py`, `test-task-search.py` |
| Настройки и сохранение | `test-section-settings.py`, `test-result-storage.py` |

При отправке в `main` [GitHub Actions](.github/workflows/deploy.yml) проверяет отступы, тесты Node, сборку и сохранение результатов в Chromium, затем публикует `dist/` на GitHub Pages.

## Лицензии графики

[Иконки Solar](src/assets/icons/solar/LICENSE.md), [Emojibase](public/emojibase-LICENSE.txt), [Unicode](public/packs/UNICODE-LICENSE.txt), [Clovlets](public/packs/clovlets/ASSET_LICENSES.md), [Noto](public/packs/noto/LICENSE.txt) и [Bananamoji](public/packs/bananamoji/LICENSE.txt).
