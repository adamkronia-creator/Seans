import type { FolderScope } from '../../data/folders';

/** Что лежит в папках раздела: «3 чата», «1 тест», «0 заданий» */
export const FOLDER_NOUNS: Record<FolderScope, [string, string, string]> = {
  chats: ['чат', 'чата', 'чатов'],
  tests: ['тест', 'теста', 'тестов'],
  tasks: ['задание', 'задания', 'заданий'],
};

const contents = { chats: 'Чаты', tests: 'Тесты', tasks: 'Задания' };

export const removeFolderText = (scope: FolderScope, name: string) =>
  `Сборник «${name}» исчезнет без возможности восстановления. ${contents[scope]} из сборника остаются в списке «Все».`;
