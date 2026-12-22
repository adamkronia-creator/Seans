import type { FolderScope } from '../../data/folders';

/** Что лежит в папках раздела: «3 чата», «1 тест», «0 заданий» */
export const FOLDER_NOUNS: Record<FolderScope, [string, string, string]> = {
  chats: ['чат', 'чата', 'чатов'],
  tests: ['тест', 'теста', 'тестов'],
  tasks: ['задание', 'задания', 'заданий'],
};

/** Что остаётся в «Все» после удаления папки */
export const removeFolderText = (scope: FolderScope, name: string) => scope === 'tasks'
  ? `Сборник «${name}» исчезнет без возможности восстановления. Задания из сборника остаются в списке «Все».`
  : `Папка «${name}» исчезнет без возможности восстановления. ${scope === 'chats' ? 'Чаты' : 'Тесты'} из папки остаются в списке «Все».`;
