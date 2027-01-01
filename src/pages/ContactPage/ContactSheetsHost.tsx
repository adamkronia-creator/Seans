import { EditContactSheet, GiftSheet, ReportSheet } from '../../components/ContactSheets/ContactSheets';
import { RemoveSheet } from '../../components/Profile/ProfileSheets';
import { clearHistory, deleteChats, sendMessage, setBlockedMany, updateContact } from '../../data/chatStore';
import type { Chat } from '../../data/chats';
import { goBackBy, useRoute } from '../../router';
import type { ContactSheet } from './ContactPage';

/** Окна профиля собеседника: какое открыто, то и показано; действия пишут в хранилище чатов и сообщают подсказкой */
export function ContactSheetsHost({ chat, sheet, onClose, say }: { chat: Chat; sheet: ContactSheet | null; onClose: () => void; say: (text: string) => void }) {
  const { prev } = useRoute();
  const done = (text: string, run: () => void) => () => {
    run();
    onClose();
    say(text);
  };
  switch (sheet) {
    case 'edit':
      return <EditContactSheet chat={chat} onClose={onClose} onSave={(v) => done('Контакт сохранён', () => updateContact(chat.id, v))()} />;
    case 'gift':
      return <GiftSheet onClose={onClose} onSend={(text) => {
        const id = sendMessage(chat.id, text);
        onClose();
        say(id ? 'Подарок добавлен в демочат' : 'Не удалось добавить подарок');
      }} />;
    case 'report':
      return <ReportSheet name={chat.name} onClose={onClose} onSend={done('В демоверсии жалоба не отправляется', () => undefined)} />;
    case 'clear':
      return (
        <RemoveSheet
          title="Очистить историю?"
          text={`Вся переписка с «${chat.name}» будет удалена. Сам чат останется в списке.`}
          confirm="Очистить"
          onClose={onClose}
          onConfirm={done('История очищена', () => clearHistory([chat.id]))}
        />
      );
    case 'block':
      return (
        <RemoveSheet
          title="Заблокировать?"
          text={`«${chat.name}» больше не сможет вам писать. Разблокировать можно в этом же меню.`}
          confirm="Заблокировать"
          onClose={onClose}
          onConfirm={done('Собеседник заблокирован', () => setBlockedMany([chat.id], true))}
        />
      );
    case 'delete':
      return (
        <RemoveSheet
          title="Удалить контакт?"
          text={`Контакт «${chat.name}» будет удалён вместе с перепиской. Это нельзя отменить.`}
          confirm="Удалить"
          onClose={onClose}
          onConfirm={() => {
            onClose();
            deleteChats([chat.id]);
            goBackBy(prev === `/chat/${chat.id}` ? 2 : 1);
          }}
        />
      );
    default:
      return null;
  }
}
