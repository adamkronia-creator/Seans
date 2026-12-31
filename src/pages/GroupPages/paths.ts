/** Адрес страницы группы или канала: /chat/<чат>/g и дальше раздел */
export const gPath = (chatId: string, sub = ''): string => `/chat/${chatId}/g${sub ? `/${sub}` : ''}`;

/** Разделы адреса: edit, type, links, link/<id>, link/new, link/<id>/edit, members, add, admins, admin/<id>, admin/new, perms, banned, requests, log, reactions */
export function groupSubOf(path: string): { chatId: string; sub: string } | null {
  const m = path.match(/^\/chat\/([^/]+)\/g(?:\/(.+?))?\/?$/);
  return m ? { chatId: m[1], sub: m[2] ?? '' } : null;
}

/** Куда ведёт «назад» с раздела, когда истории нет (открыли по прямой ссылке) */
export function groupParentOf(chatId: string, sub: string): string {
  const [head, second, third] = sub.split('/');
  if (sub === '') return `/chat/${chatId}`;
  if (head === 'edit' || head === 'add' || head === 'members') return gPath(chatId);
  if (head === 'link') return third === 'edit' ? gPath(chatId, `link/${second}`) : gPath(chatId, 'links');
  if (head === 'admin') return gPath(chatId, 'admins');
  return gPath(chatId, 'edit');
}
