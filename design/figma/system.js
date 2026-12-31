// Плагин работает только на пустой странице. Ресурсы передаёт build.mjs.
async function buildSystem(figma, assets) {
  const data = {
    colors: {
      'bg-canvas': ['F5F6F8', '0E1622'],
      'bg-raised': ['FFFFFF', '182537'],
      'bg-subtle': ['F0F2F4', '233348'],
      'bg-field': ['FFFFFF', '233348'],
      'text-primary': ['1F1F1F', 'EDF3FD'],
      'text-secondary': ['597288', 'B2C2DA'],
      'text-icon': ['788C9E', 'A4B9D5'],
      'text-link': ['0088FF', '79BAFF'],
      'action-primary': ['0088FF', '79BAFF'],
      'action-primary-text': ['FFFFFF', 'FFFFFF'],
      'picked-ink': ['05734D', '83F1CC'],
      'picked-fill': ['E0F8ED', '144E47'],
      'accent-gradient-from': ['0095E5', '2073CF'],
      'accent-gradient-to': ['0077DB', '3561D9'],
      'border-focus': ['0088FF', '79BAFF'],
      'color-bg-fill-strong': ['0027451A', '485C77'],
    },
    ty: {
      display: [28, 36, 'Semi Bold'],
      title: [20, 28, 'Semi Bold'],
      headline: [18, 24, 'Semi Bold'],
      'list-title': [16, 20, 'Semi Bold'],
      body: [16, 24, 'Regular'],
      button: [16, 24, 'Medium'],
      label: [14, 20, 'Medium'],
      help: [14, 20, 'Regular'],
      meta: [12, 16, 'Medium'],
    },
    sizes: {
      'radius-xs': 4,
      'radius-sm': 8,
      'radius-md': 12,
      'bubble-radius': 20,
      'radius-lg': 24,
      'radius-sheet': 24,
      'radius-pill': 999,
      'size-control-sm': 32,
      'size-control': 40,
      'size-touch': 48,
      'size-bar': 56,
      'size-avatar-sm': 40,
      'size-avatar-md': 48,
      'size-avatar-lg': 56,
      'size-icon-lg': 24,
      'page-gutter': 16,
      'block-gap': 16,
      'controls-gap': 8,
      'avatar-text-gap': 12,
      'space-1': 4,
      'space-2': 8,
      'space-3': 12,
      'space-4': 16,
      'space-5': 20,
      'space-6': 24,
      'space-7': 28,
      'space-8': 32,
      'space-9': 36,
      'space-10': 40,
      'space-11': 44,
      'space-12': 48,
      'space-13': 52,
      'space-14': 56,
      'space-15': 60,
      'space-16': 64,
    },
  };
  const rgb = (h) => ({
    r: parseInt(h.slice(0, 2), 16) / 255,
    g: parseInt(h.slice(2, 4), 16) / 255,
    b: parseInt(h.slice(4, 6), 16) / 255,
    ...(h.length === 8 ? { a: parseInt(h.slice(6), 16) / 255 } : {}),
  });
  const page = figma.currentPage;
  await figma.setCurrentPageAsync(page);
  if (page.children.length) throw Error('Выберите пустую страницу');
  if ((await apiCollections()).some((c) => c.name === 'Сеанс • Тема'))
    throw Error('Библиотека уже создана в этом файле');
  async function apiCollections() {
    return figma.variables.getLocalVariableCollectionsAsync();
  }
  page.name = 'Сеанс   /   Дизайн-система';
  const api = figma.variables,
    base = api.createVariableCollection('Сеанс • Значения'),
    theme = api.createVariableCollection('Сеанс • Тема'),
    dims = api.createVariableCollection('Сеанс • Размеры');
  const L = theme.defaultModeId;
  theme.renameMode(L, 'Светлая');
  let D = null;
  try {
    D = theme.addMode('Ночная');
  } catch (e) {}
  const variables = {},
    styles = {},
    prims = {};
  function make(name, col, type, key, scopes) {
    let v = api.createVariable(name, col, type);
    v.scopes = scopes;
    v.setVariableCodeSyntax('WEB', 'var(--' + key + ')');
    return v;
  }
  function alias(value, key) {
    const k = String(value);
    if (!prims[k]) {
      const color = typeof value === 'string',
        v = make((color ? 'Цвет/' : 'Шкала/') + k, base, color ? 'COLOR' : 'FLOAT', key, []);
      v.setValueForMode(base.defaultModeId, color ? rgb(k) : value);
      prims[k] = v;
    }
    return api.createVariableAlias(prims[k]);
  }
  for (const [k, pair] of Object.entries(data.colors)) {
    const scope =
      k === 'border-focus'
        ? ['STROKE_COLOR']
        : k.startsWith('text-') || k.endsWith('ink') || k.endsWith('text')
          ? ['TEXT_FILL', 'SHAPE_FILL', 'STROKE_COLOR']
          : ['FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR'];
    const name = k.split('-')[0] + '/' + k;
    const v = make((D ? '' : 'Светлая/') + name, theme, 'COLOR', k, scope);
    variables[k] = v.id;
    v.setValueForMode(L, alias(pair[0], k));
    if (D) v.setValueForMode(D, alias(pair[1], k));
    else {
      let n = make('Ночная/' + name, theme, 'COLOR', k, scope);
      n.setValueForMode(L, alias(pair[1], k));
      variables['dark-' + k] = n.id;
    }
  }
  for (const [k, val] of Object.entries(data.sizes)) {
    const r = k.includes('radius'),
      s = k.startsWith('size-');
    const v = make(
      (r ? 'Углы/' : s ? 'Элементы/' : 'Интервалы/') + k,
      dims,
      'FLOAT',
      k,
      r ? ['CORNER_RADIUS'] : s ? ['WIDTH_HEIGHT'] : ['GAP', 'WIDTH_HEIGHT'],
    );
    v.setValueForMode(dims.defaultModeId, alias(val, k));
    variables[k] = v.id;
  }
  for (const [k, [size, h, style]] of Object.entries(data.ty)) {
    let font = { family: 'Inter', style };
    await figma.loadFontAsync(font);
    let t = figma.createTextStyle();
    t.name = 'Сеанс/' + k;
    t.fontName = font;
    t.fontSize = size;
    t.lineHeight = { unit: 'PIXELS', value: h };
    t.description = 'var(--type-' + k + ')';
    styles[k] = t.id;
  }
  const fx = figma.createEffectStyle();
  fx.name = 'Сеанс/Карточка настроек';
  fx.effects = [
    {
      type: 'DROP_SHADOW',
      color: { r: 22 / 255, g: 46 / 255, b: 84 / 255, a: 0.04 },
      offset: { x: 0, y: 1 },
      radius: 3,
      spread: 0,
      visible: true,
      blendMode: 'NORMAL',
    },
  ];
  const vars = {};
  for (const [k, id] of Object.entries(variables)) vars[k] = await api.getVariableByIdAsync(id);
  const hashes = {};
  for (const [key, base64] of Object.entries(assets.images))
    hashes[key] = figma.createImage(figma.base64Decode(base64)).hash;
  const font = { family: 'Inter', style: 'Semi Bold' };
  await figma.loadFontAsync(font);
  const ink = '#122742',
    muted = '#506580',
    white = '#FFFFFF',
    blue = '#116DCF',
    deep = '#102640',
    mint = '#99EFCD';
  // При ограничении на число режимов используем отдельные варианты для двух тем.
  let night = false;
  function variable(key) {
    return vars[night && !D ? 'dark-' + key : key] || vars[key];
  }
  function paint(k) {
    if (k.startsWith('#')) return { type: 'SOLID', color: rgb(k.slice(1)) };
    if (k === 'gradient') {
      const stops = ['accent-gradient-from', 'accent-gradient-to'].map((key, i) => ({
        position: i,
        color: { ...rgb(data.colors[key][night ? 1 : 0]), a: 1 },
        boundVariables: { color: api.createVariableAlias(variable(key)) },
      }));
      return {
        type: 'GRADIENT_LINEAR',
        gradientTransform: [
          [0.26, 0.96, -0.11],
          [-0.96, 0.26, 0.85],
        ],
        gradientStops: stops,
      };
    }
    const color = rgb(data.colors[k][night ? 1 : 0]);
    return api.setBoundVariableForPaint(
      { type: 'SOLID', color: { r: color.r, g: color.g, b: color.b }, opacity: color.a ?? 1 },
      'color',
      variable(k),
    );
  }
  function fill(n, k) {
    n.fills = k ? [paint(k)] : [];
  }
  function photo(n, k) {
    n.fills = [{ type: 'IMAGE', imageHash: hashes[k], scaleMode: 'FILL' }];
  }
  function dim(n, key, val) {
    const num = typeof val === 'number' ? val : data.sizes[val];
    n[key] = num;
    if (typeof val === 'string') n.setBoundVariable(key, vars[val]);
  }
  function round(n, r) {
    const names = ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'];
    names.forEach((key, i) => dim(n, key, Array.isArray(r) ? r[i] : r));
  }
  function place(n, p, name, x, y, w, h, bg, r = 0) {
    p.appendChild(n);
    n.name = name;
    n.resize(w, h);
    n.x = x;
    n.y = y;
    fill(n, bg);
    if (r) round(n, r);
    return n;
  }
  function frame(p, name, x, y, w, h, bg, r) {
    const n = place(figma.createFrame(), p, name, x, y, w, h, bg, r);
    n.clipsContent = false;
    return n;
  }
  function box(p, name, x, y, w, h, bg, r) {
    return place(figma.createRectangle(), p, name, x, y, w, h, bg, r);
  }
  function flow(n, axis = 'HORIZONTAL', gap = 0, pad = 0, vpad = pad) {
    n.layoutMode = axis;
    n.primaryAxisSizingMode = 'FIXED';
    n.counterAxisSizingMode = 'FIXED';
    n.primaryAxisAlignItems = 'CENTER';
    n.counterAxisAlignItems = axis === 'HORIZONTAL' ? 'CENTER' : 'MIN';
    for (const [key, val] of Object.entries({
      itemSpacing: gap,
      paddingTop: vpad,
      paddingBottom: vpad,
      paddingLeft: pad,
      paddingRight: pad,
    }))
      dim(n, key, val ? 'space-' + val / 4 : 0);
    return n;
  }
  async function txt(p, name, value, x, y, style, color, w) {
    const t = figma.createText();
    p.appendChild(t);
    t.name = name;
    if (typeof style === 'string') await t.setTextStyleIdAsync(styles[style]);
    else {
      t.fontName = font;
      t.fontSize = style;
      t.lineHeight = { unit: 'PIXELS', value: Math.ceil(style * 1.16) };
      t.letterSpacing = { unit: 'PERCENT', value: -3 };
    }
    t.characters = value;
    fill(t, color);
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
    if (w) {
      t.resize(w, t.height);
      t.textAutoResize = 'HEIGHT';
    }
    t.x = x;
    t.y = y;
    return t;
  }
  const C = {},
    sets = [],
    icons = {},
    components = [];
  function use(parent, component, x = 0, y = 0) {
    const n = component.createInstance();
    parent.appendChild(n);
    n.x = x;
    n.y = y;
    return n;
  }
  function tint(n, color) {
    for (const path of n.findAll(
      (q) => q.type === 'VECTOR' || q.type === 'ELLIPSE' || q.type === 'RECTANGLE' || q.type === 'LINE',
    )) {
      if (path.fills.length) fill(path, color);
      if (path.strokes.length) path.strokes = [paint(color)];
    }
  }
  function icon(p, key, x = 0, y = 0, color = 'text-icon', size = 24) {
    const n = use(p, icons[key], x, y);
    if (size !== 24) n.rescale(size / 24);
    tint(n, color);
    return n;
  }
  const X = 2640;
  for (const [key, svg] of Object.entries(assets.svgs)) {
    const i = Object.keys(icons).length;
    const n = place(figma.createComponent(), page, 'Solar/' + key, X + 40 + i * 66, 196, 24, 24, null);
    const v = figma.createNodeFromSvg(svg);
    n.appendChild(v);
    v.name = 'Контур';
    v.fills = [];
    v.x = 0;
    v.y = 0;
    v.resize(24, 24);
    tint(n, 'text-primary');
    icons[key] = n;
    n.description = 'Solar Icons · 480 Design · CC BY 4.0';
  }
  function variant(key, label) {
    return C[key + '|' + label + '|' + (night && !D ? 1 : 0)];
  }
  const files = {
    FavoriteButton: 'LibraryCard/FavoriteButton',
    StepButtons: 'TestSettings/SettingsActions',
    SettingsSwitch: 'TestSettings/SettingsPanels',
  };
  async function family(key, title, prop, options, col, y, step, w, h, draw, labels = []) {
    const children = [],
      rows = D ? 1 : 2;
    for (let mode = 0; mode < rows; mode++) {
      night = mode === 1;
      for (let i = 0; i < options.length; i++) {
        const label = options[i],
          name = prop + '=' + label + (D ? '' : ', Тема=' + (night ? 'Ночная' : 'Светлая'));
        const n = place(
          figma.createComponent(),
          page,
          name,
          X + col * 424 + 20,
          y + 48 + children.length * step,
          w,
          h,
          null,
        );
        n.clipsContent = false;
        await draw(n, i);
        children.push(n);
        components.push(n);
        C[key + '|' + label + '|' + mode] = n;
      }
    }
    night = false;
    const set = figma.combineAsVariants(children, page);
    set.name = 'Сеанс/' + title;
    set.description =
      'https://github.com/adamkronia-creator/Seans/blob/main/src/components/' +
      (files[key] || key + '/' + key) +
      '.tsx';
    set.x = X + col * 424;
    set.y = y + 36;
    set.fills = [{ type: 'SOLID', color: rgb('E9EEF4') }];
    set.strokes = [];
    set.cornerRadius = 24;
    set.resize(400, step * children.length + 32);
    children.forEach((n, i) => {
      n.x = 20;
      n.y = 16 + i * step;
    });
    for (const role of labels) {
      // Разные варианты могут иметь разный текст по умолчанию.
      const values = new Map();
      for (const n of children) {
        const text = n.findOne((t) => t.type === 'TEXT' && t.name === role);
        if (!text) continue;
        if (!values.has(text.characters)) values.set(text.characters, []);
        values.get(text.characters).push([n, text]);
      }
      for (const [value, items] of values) {
        const suffix = values.size === 1 ? '' : ' · ' + items[0][0].name.split(',')[0].split('=')[1];
        const id = set.addComponentProperty(role + suffix, 'TEXT', value);
        for (const [, t] of items) t.componentPropertyReferences = { characters: id };
      }
    }
    sets.push(set);
    await txt(page, key, title + '   /   ' + key, X + col * 424 + 4, y, 'label', ink);
  }
  const pill = 'radius-pill',
    lg = 'radius-lg',
    br = 'bubble-radius',
    xs = 'radius-xs';
  const unit = D ? 1 : 2;
  await family(
    'StepButtons',
    'Кнопка',
    'Состояние',
    ['Основное', 'Вторичное', 'Недоступно'],
    0,
    290,
    64,
    360,
    48,
    async (n, i) => {
      flow(n);
      round(n, pill);
      fill(n, i === 0 ? 'gradient' : i === 1 ? 'bg-raised' : 'bg-subtle');
      await txt(
        n,
        'Действие',
        'Продолжить',
        0,
        0,
        'button',
        i === 0 ? 'action-primary-text' : i === 1 ? 'text-link' : 'text-secondary',
      );
    },
    ['Действие'],
  );
  await family(
    'Switch',
    'Переключатель',
    'Включён',
    ['Да', 'Нет'],
    0,
    380 + 192 * unit,
    48,
    48,
    32,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 0, 4);
      n.primaryAxisAlignItems = i ? 'MIN' : 'MAX';
      round(n, pill);
      fill(n, i ? 'color-bg-fill-strong' : 'gradient');
      box(n, 'Ползунок', 0, 0, 24, 24, 'action-primary-text', pill);
    },
  );
  await family(
    'Chip',
    'Фильтр',
    'Выбран',
    ['Да', 'Нет'],
    0,
    470 + 288 * unit,
    48,
    116,
    32,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 8, 12, 0);
      round(n, pill);
      fill(n, i ? 'bg-raised' : 'picked-fill');
      await txt(n, 'Подпись', 'Все чаты', 0, 0, 'label', i ? 'text-secondary' : 'picked-ink');
    },
    ['Подпись'],
  );
  await family(
    'Badge',
    'Счётчик',
    'Вид',
    ['Акцент', 'Тихий'],
    0,
    560 + 384 * unit,
    40,
    24,
    24,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 0, 4, 0);
      round(n, pill);
      fill(n, i ? 'bg-subtle' : 'gradient');
      await txt(n, 'Число', '3', 0, 0, 'meta', i ? 'text-secondary' : 'action-primary-text');
    },
    ['Число'],
  );
  await family(
    'Avatar',
    'Аватар',
    'Размер',
    ['40', '48', '56'],
    0,
    650 + 464 * unit,
    68,
    48,
    48,
    async (n, i) => {
      const s = [40, 48, 56][i];
      n.resize(s, s);
      round(n, pill);
      photo(n, ['alisa', 'maxim', 'vera'][i]);
      n.clipsContent = true;
    },
  );
  await family(
    'SearchField',
    'Поиск',
    'Состояние',
    ['Пусто', 'Заполнено'],
    0,
    740 + 668 * unit,
    56,
    360,
    40,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 8, 12, 0);
      round(n, pill);
      fill(n, 'bg-field');
      icon(n, 'magnifier', 0, 0, 'text-icon', 20);
      let t = await txt(
        n,
        i ? 'Запрос' : 'Подсказка',
        i ? 'Активация' : 'Поиск',
        0,
        0,
        'body',
        i ? 'text-primary' : 'text-secondary',
        264,
      );
      t.layoutSizingHorizontal = 'FILL';
      if (i) icon(n, 'close', 0, 0, 'text-icon', 20);
    },
    ['Запрос', 'Подсказка'],
  );

  await family(
    'ChatItem',
    'Строка чата',
    'Статус',
    ['Непрочитано', 'Прочитано', 'Без звука'],
    1,
    290,
    96,
    360,
    80,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 12, 16, 8);
      round(n, lg);
      fill(n, 'bg-raised');
      use(n, variant('Avatar', ['48', '56', '40'][i]));
      const body = flow(frame(n, 'Диалог', 0, 0, 208, 48), 'VERTICAL', 4);
      body.layoutSizingHorizontal = 'FILL';
      await txt(body, 'Имя', ['Максим', 'Вера', 'Алиса'][i], 0, 0, 'list-title', 'text-primary');
      await txt(
        body,
        'Последнее сообщение',
        ['Увидимся в четверг!', 'Уже веду дневник', 'Спасибо за задание'][i],
        0,
        0,
        'help',
        'text-secondary',
      );
      const meta = flow(frame(n, 'Активность', 0, 0, 42, 44), 'VERTICAL', 4);
      meta.counterAxisAlignItems = 'MAX';
      await txt(meta, 'Время', ['12:48', '11:20', '10:15'][i], 0, 0, 'meta', 'text-secondary');
      if (i !== 1) use(meta, variant('Badge', i === 0 ? 'Акцент' : 'Тихий'));
    },
    ['Имя', 'Последнее сообщение', 'Время'],
  );
  await family(
    'MessageBubble',
    'Сообщение',
    'Направление',
    ['Входящее', 'Исходящее'],
    1,
    380 + 288 * unit,
    68,
    260,
    48,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 8, 12, 8);
      n.primaryAxisSizingMode = 'AUTO';
      round(n, i ? [br, br, xs, br] : [br, br, br, xs]);
      fill(n, i ? 'gradient' : 'bg-raised');
      await txt(
        n,
        'Сообщение',
        i ? 'Да, до встречи!' : 'В четверг в 15:00?',
        0,
        0,
        'body',
        i ? 'action-primary-text' : 'text-primary',
      );
      await txt(
        n,
        'Время',
        i ? '12:49' : '12:48',
        0,
        0,
        'meta',
        i ? 'action-primary-text' : 'text-secondary',
      );
      if (i) icon(n, 'check-read', 0, 0, 'action-primary-text', 16);
    },
    ['Сообщение', 'Время'],
  );
  await family(
    'MessageInput',
    'Ввод сообщения',
    'Состояние',
    ['Пусто', 'Текст'],
    1,
    470 + 424 * unit,
    72,
    360,
    56,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 12, 12, 8);
      fill(n, 'bg-raised');
      round(n, pill);
      icon(n, 'paperclip');
      let t = await txt(
        n,
        i ? 'Черновик' : 'Подсказка',
        i ? 'Спасибо!' : 'Сообщение',
        0,
        0,
        'body',
        i ? 'text-primary' : 'text-secondary',
        200,
      );
      t.layoutSizingHorizontal = 'FILL';
      icon(n, 'smile-circle');
      const send = flow(frame(n, 'Действие', 0, 0, 40, 40, i ? 'gradient' : null, pill));
      icon(send, i ? 'plane-bold' : 'microphone', 0, 0, i ? 'action-primary-text' : 'text-icon');
    },
    ['Черновик', 'Подсказка'],
  );
  await family(
    'SettingsSwitch',
    'Строка настроек',
    'Включено',
    ['Да', 'Нет'],
    1,
    560 + 568 * unit,
    80,
    360,
    64,
    async (n, i) => {
      flow(n, 'HORIZONTAL', 12, 16, 8);
      fill(n, 'bg-raised');
      round(n, lg);
      icon(n, 'bell', 0, 0, 'text-link');
      let t = await txt(n, 'Параметр', 'Уведомления', 0, 0, 'body', 'text-primary', 218);
      t.layoutSizingHorizontal = 'FILL';
      use(n, variant('Switch', i ? 'Нет' : 'Да'));
    },
    ['Параметр'],
  );
  await family(
    'TabBar',
    'Навигация',
    'Раздел',
    ['Задания', 'Диагностика', 'Чаты', 'Профиль'],
    1,
    650 + 728 * unit,
    88,
    360,
    72,
    async (n, i) => {
      const bar = flow(frame(n, 'Панель', 0, 16, 360, 56, 'bg-raised'), 'HORIZONTAL', 0, 8, 0);
      bar.primaryAxisAlignItems = 'SPACE_BETWEEN';
      for (let j = 0; j < 4; j++) {
        if (j === 2) frame(bar, 'Место действия', 0, 0, 72, 48);
        const tab = flow(frame(bar, ['Задания', 'Диагностика', 'Чаты', 'Профиль'][j], 0, 0, 60, 48));
        icon(
          tab,
          ['fire-square', 'document-text', 'chat-round-dots', 'user'][j],
          0,
          0,
          i === j ? 'text-link' : 'text-icon',
        );
      }
      const plus = flow(frame(n, 'Создать', 152, 0, 56, 56, 'gradient', pill));
      icon(plus, 'add', 0, 0, 'action-primary-text');
    },
  );
  await family(
    'LibraryCard',
    'Материал',
    'Раздел',
    ['Практика', 'Диагностика'],
    2,
    290,
    356,
    360,
    336,
    async (n, i) => {
      flow(n, 'VERTICAL');
      n.primaryAxisAlignItems = 'MIN';
      n.clipsContent = true;
      round(n, lg);
      fill(n, 'bg-raised');
      const cover = box(n, 'Обложка', 0, 0, 360, 192, null);
      photo(cover, i ? 'gad' : 'task');
      cover.layoutSizingHorizontal = 'FILL';
      const copy = flow(frame(n, 'Описание', 0, 0, 360, 144), 'VERTICAL', 8, 16, 12);
      copy.layoutSizingHorizontal = 'FILL';
      copy.primaryAxisAlignItems = 'MIN';
      const line = flow(frame(copy, 'Раздел и избранное', 0, 0, 328, 24), 'HORIZONTAL', 8);
      line.layoutSizingHorizontal = 'FILL';
      line.primaryAxisAlignItems = 'SPACE_BETWEEN';
      await txt(
        line,
        'Раздел',
        i ? 'Диагностика    /    GAD-7' : 'Практика    /    Планирование',
        0,
        0,
        'label',
        'text-link',
      );
      icon(line, i ? 'heart' : 'heart-bold', 0, 0, 'text-link', 20);
      let title = await txt(
        copy,
        'Название',
        i ? 'Опросник генерализованного тревожного расстройства' : 'Поведенческая активация',
        0,
        0,
        'headline',
        'text-primary',
        328,
      );
      title.layoutSizingHorizontal = 'FILL';
      const t = await txt(
        copy,
        'Описание',
        i
          ? 'Экспресс-диагностика тревожности'
          : 'Составьте план посильных дел. Оцените настроение до и после каждого занятия.',
        0,
        0,
        'help',
        'text-secondary',
        328,
      );
      t.layoutSizingHorizontal = 'FILL';
    },
    ['Название', 'Описание'],
  );
  await family(
    'FavoriteButton',
    'Избранное',
    'Сохранено',
    ['Да', 'Нет'],
    2,
    380 + 712 * unit,
    64,
    48,
    48,
    async (n, i) => {
      flow(n);
      round(n, pill);
      fill(n, 'bg-raised');
      icon(n, i ? 'heart' : 'heart-bold', 0, 0, 'text-link');
    },
  );

  page.backgrounds = [paint('#D5DFEA')];
  const start = frame(page, '01   Сеанс   /   Обзор', 0, 0, 1248, 1632, '#F9FAFC');
  const guide = frame(page, '02   Основы   /   Переменные и стили', 1320, 0, 1248, 1632, '#F9FAFC');
  const hero = frame(start, 'Обложка', 0, 0, 1248, 412, deep);
  await txt(hero, 'Рубрика', 'ДИЗАЙН-СИСТЕМА     /     01', 52, 48, 'label', mint);
  await txt(hero, 'Название', 'Сеанс', 46, 100, 110, white);
  await txt(hero, 'Описание', 'Чаты, диагностика и практика', 52, 248, 32, white);
  await txt(hero, 'Формула', 'Inter     /     Сетка 8 и 4 px     /     Две темы', 52, 328, 'body', '#BBD0E7');
  const scene = frame(hero, 'Переписка', 672, 40, 520, 332, null, 36);
  photo(scene, 'bg');
  const show = (p, key, label, x, y) => use(p, variant(key, label), x, y);
  show(scene, 'Avatar', '48', 32, 40);
  show(scene, 'MessageBubble', 'Входящее', 92, 40);
  const sent = show(scene, 'MessageBubble', 'Исходящее', 236, 110);
  sent.x = 488 - sent.width;
  show(scene, 'MessageInput', 'Текст', 80, 236);
  await txt(start, 'Заголовок', 'Интерфейс в двух темах', 48, 458, 42, ink);
  await txt(
    start,
    'Описание',
    'Примеры связаны с компонентами. Выберите экземпляр, чтобы изменить текст или состояние.',
    48,
    524,
    'body',
    muted,
  );
  for (const dark of [false, true]) {
    night = dark;
    const col = frame(start, dark ? 'Ночная' : 'Светлая', dark ? 452 : 48, 592, 392, 928, 'bg-canvas', 32);
    if (D) col.setExplicitVariableModeForCollection(theme, dark ? D : L);
    await txt(col, 'Тема', col.name, 20, 24, 'display', 'text-primary');
    icon(col, 'settings', 344, 30, 'text-primary');
    show(col, 'SearchField', 'Пусто', 16, 80);
    show(col, 'ChatItem', 'Непрочитано', 16, 136);
    show(col, 'SettingsSwitch', 'Да', 16, 228);
    show(col, 'LibraryCard', dark ? 'Диагностика' : 'Практика', 16, 308);
    show(col, 'MessageBubble', 'Входящее', 16, 664);
    const out = show(col, 'MessageBubble', 'Исходящее', 116, 724);
    out.x = 376 - out.width;
    show(col, 'StepButtons', 'Основное', 16, 792);
    show(col, 'TabBar', dark ? 'Диагностика' : 'Чаты', 16, 852);
  }
  night = false;
  const aside = frame(start, 'Как пользоваться', 880, 592, 320, 928, null);
  await txt(aside, 'Заголовок', 'Как работать', 0, 16, 30, ink);
  const instructions = [
    [
      '01   /   Основы',
      'На соседнем поле собраны цвета, стили текста и размеры. Имена переменных совпадают с CSS.',
    ],
    [
      '02   /   Компоненты',
      'Перетащите элемент из Assets. В правой панели выберите вариант и измените подпись.',
    ],
    [
      '03   /   Тема',
      D
        ? 'На родительском фрейме смените режим коллекции «Сеанс • Тема». Вложенные элементы обновятся вместе.'
        : 'У экземпляра выберите вариант «Светлая» или «Ночная». Цвета обеих тем хранятся в коллекции «Сеанс • Тема».',
    ],
    [
      '04   /   Форма',
      'Карточки без обводки. Углы блоков 24 px, сообщений 20 px. У края со стороны автора оставьте 4 px.',
    ],
    [
      '05   /   Нажатие',
      'Для значка 24 px оставьте область нажатия 48 × 48 px. При работе с клавиатурой сохраняйте видимый фокус.',
    ],
  ];
  for (let i = 0; i < instructions.length; i++) {
    const y = 86 + 166 * i;
    await txt(aside, 'Шаг', instructions[i][0], 0, y, 'headline', blue);
    await txt(aside, 'Подсказка', instructions[i][1], 0, y + 36, 'body', muted, 302);
  }
  async function foot(p, a, b) {
    box(p, 'Линия', 48, 1560, 1152, 1, '#D6E0EB');
    await txt(p, 'Источник', a, 48, 1584, 'label', muted);
    const n = await txt(p, 'Раздел', b, 900, 1584, 'label', muted);
    n.x = 1200 - n.width;
  }
  await foot(start, 'Сеанс    /    React + TypeScript    /    6b13861d', '01     Обзор');
  await txt(guide, 'Рубрика', 'СЕАНС     /     02', 48, 44, 'label', blue);
  await txt(guide, 'Заголовок', 'Основы интерфейса', 46, 84, 54, ink);
  await txt(
    guide,
    'Описание',
    'Цвета однотонного фона, типографика Inter и размеры в CSS-пикселях.',
    48,
    172,
    'body',
    muted,
  );
  await txt(guide, 'Раздел', 'Палитра', 48, 246, 32, ink);
  await txt(guide, 'Раздел', 'Типографика', 688, 246, 32, ink);
  for (const [x, title] of [
    [48, 'Роль'],
    [308, 'Светлая'],
    [478, 'Ночная'],
    [688, 'Стиль'],
    [1084, 'Кегль / строка'],
  ])
    await txt(guide, 'Заголовок столбца', title, x, 314, 'label', muted);
  let row = 0;
  for (const [key, pair] of Object.entries(data.colors)) {
    const y = 356 + row * 46;
    await txt(guide, key, key, 48, y + 4, 'label', ink);
    for (let i = 0; i < 2; i++) {
      night = i === 1;
      let x = 308 + i * 170;
      const swatch = box(guide, key, x, y, 32, 28, key, 8);
      if (D) swatch.setExplicitVariableModeForCollection(theme, i ? D : L);
      await txt(guide, 'HEX', '#' + pair[i], x + 42, y + 4, 'help', muted);
    }
    row++;
  }
  night = false;
  const samples = [
    'Профиль',
    'Настройки чатов',
    'Карточка задания',
    'Имя собеседника',
    'Основной текст',
    'Продолжить',
    'Все чаты',
    'Подпись под заголовком',
    'Сегодня, 12:48',
  ];
  for (const [i, [k, [size, h, weight]]] of Object.entries(data.ty).entries()) {
    const y = 354 + 82 * i;
    await txt(guide, 'Роль', 'type-' + k + '    /    ' + weight, 688, y, 'meta', muted);
    await txt(guide, 'Образец', samples[i], 688, y + 24, k, ink);
    await txt(guide, 'Размер', size + ' / ' + h, 1116, y + 26, 'label', muted);
  }
  const scale = frame(guide, 'Геометрия', 48, 1136, 1152, 376, deep, lg);
  await txt(scale, 'Раздел', 'Интервалы', 32, 30, 28, white);
  await txt(scale, 'Раздел', 'Скругления', 624, 30, 28, white);
  for (const [i, s] of [4, 8, 12, 16, 20, 24, 32, 40, 48, 56].entries()) {
    box(scale, 'space-' + s / 4, 32 + i * 54, 192 - 2 * s, 30, 2 * s, mint, 4);
    await txt(scale, 'Значение', String(s), 34 + i * 54, 208, 'label', white);
  }
  for (const [i, k] of [xs, 'radius-sm', 'radius-md', br, lg, pill].entries()) {
    box(scale, k, 624 + i * 84, 128, 64, 64, '#83BDFF', k);
    await txt(scale, 'Значение', i === 5 ? 'Круг' : String(data.sizes[k]), 636 + i * 84, 208, 'label', white);
  }
  await txt(
    scale,
    'Правило',
    'Базовый шаг 8 px, малый шаг 4 px. Поля страницы\nи внутренние отступы карточек по 16 px.',
    32,
    274,
    'body',
    '#CFDFF2',
  );
  await txt(
    scale,
    'Правило',
    'Внутри групп оставляйте малые радиусы.\nКрупные углы задают силуэт всего блока.',
    624,
    274,
    'body',
    '#CFDFF2',
  );
  await foot(
    guide,
    'src/styles    /    tokens.css    ·    pm-tokens.css    ·    night-theme.css',
    '02     Основы',
  );
  await txt(page, 'Рубрика', 'СЕАНС     /     03', X, 8, 'label', blue);
  await txt(page, 'Заголовок', 'Компоненты', X, 44, 52, ink);
  await txt(
    page,
    'Описание',
    'Меняйте варианты в экземплярах. Ссылка на React-компонент указана в описании каждого набора.',
    X,
    122,
    'body',
    muted,
  );
  await txt(
    page,
    'Лицензия',
    'Solar Icons    /    480 Design    /    CC BY 4.0     ·     creativecommons.org/licenses/by/4.0',
    X,
    246,
    'meta',
    muted,
  );
  figma.viewport.scrollAndZoomIntoView([start]);
  return {
    sets: sets.length,
    variants: components.length,
    icons: Object.keys(icons).length,
    styles: Object.keys(styles).length,
    variables: (await api.getLocalVariablesAsync()).length,
    mode: theme.modes.length,
  };
}
