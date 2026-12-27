/** Одинаковые подписи и значки в профиле и в редакторе. */
export const basicFields = {
  name: { label: 'Имя пользователя', icon: 'user' },
  username: { label: 'Никнейм', icon: 'at' },
  phone: { label: 'Телефон', icon: 'phone' },
  birthday: { label: 'Дата рождения', icon: 'cake' },
  headline: { label: 'Специализация', icon: 'badge' },
  status: { label: 'Статус', icon: 'about' },
  city: { label: 'Город', icon: 'city' },
  family: { label: 'Семейное положение', icon: 'heart' },
  gender: { label: 'Пол', icon: 'user' },
} as const;

export type BasicField = keyof typeof basicFields;
