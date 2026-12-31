# Интерфейс «Сеанса»

## Правила отступов

Основная сетка — 8 px, для мелких интервалов — 4 px. Порядок подключения стилей задан в [main.tsx](src/main.tsx). Перед изменением общего размера проверь [layout.css](src/styles/layout.css) и переопределения темы.

| Элемент | Переменные | Размер в CSS-пикселях |
| --- | --- | --- |
| Поля страницы и карточки, расстояние между блоками | `--page-gutter`, `--card-pad`, `--block-gap` | 16 |
| Ряд кнопок | `--controls-gap` | 8 |
| Шапка | `--size-bar`, `--header-h` | 56 и 56 с верхней безопасной зоной |
| Значки | `--size-icon-sm`, `--size-icon-lg` | 16 и 24 |
| Компактные, обычные и крупные кнопки | `--size-control-sm`, `--size-control`, `--size-touch` | 32, 40 и 48 |
| Аватары в списке | `--size-avatar-sm`, `--size-avatar-md`, `--size-avatar-lg` | 40, 48 и 56 |
| От аватара до текста | `--avatar-text-gap` | 12 |

Размер значка и область нажатия задаются отдельно. В панели эмодзи значки имеют размер 20 × 20 px, внешние отступы — 16 px. У строк с аватарами используй `data-list-size` и [list-rows.css](src/styles/list-rows.css).

Учитывай системные области один раз. Для конца списка выбирай `--scroll-bottom`, `--scroll-bottom-tabbar` или `--scroll-bottom-actions` по наличию нижней навигации и кнопок. Проверь доступность последней строки при открытой клавиатуре.

## Цвет и типографика

- Базовые цвета и размеры определены в [tokens.css](src/styles/tokens.css). Роли цветов и текста — в [pm-tokens.css](src/styles/pm-tokens.css). Для фона подходят `--bg-canvas`, `--bg-raised`, `--bg-field`. Для текста — `--text-primary`, `--text-secondary`, `--text-link`.
- Проверь [светлую](src/styles/white-theme.css) и [ночную](src/styles/night-theme.css) темы. Для нового состояния задай общую роль цвета, чтобы его можно было менять в одном месте.
- Используй `font: var(--type-body)` для основного текста, `--type-title` для шапки, `--type-list-title` для названия строки, `--type-button` для действия и `--type-meta` для времени. Проверь длинный текст и увеличение шрифта в [reading-size.css](src/styles/reading-size.css).

## Повторное использование

- Для шапок и карточек настроек см. [settings-page.css](src/styles/settings-page.css). Для поиска используй `SearchField`. Для нижних панелей выбери компонент по [таблице сценариев](docs/bottom-sheets.md).
- Значки Solar Icons от [480 Design](https://www.figma.com/community/file/1166831539721848736) подключаются через `?react`, размер задан в `em`, цвет — через `currentColor`. Сохраняй [атрибуцию CC BY 4.0](src/assets/icons/solar/LICENSE.md).
- У интерактивного элемента должны быть доступное имя и видимый фокус. После закрытия окна возвращай фокус к вызвавшей его кнопке. Учитывай `prefers-reduced-motion` и проверяй жесты вместе с клавиатурой.
