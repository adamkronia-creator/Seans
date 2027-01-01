import { Button } from '../Controls/Button';
import { useState } from 'react';
import { Frame, FrameLineField, FrameTextField } from '../Frame/Frame';
import type { Chat } from '../../data/chats';
import './ContactSheets.css';

/* Нижние окна профиля собеседника: изменить контакт, подарок, жалоба. Каркас и поля — общие для окон (Frame) */

/** Изменить контакт: имя и телефон */
export function EditContactSheet({ chat, onSave, onClose }: { chat: Chat; onSave: (v: { name: string; phone: string }) => void; onClose: () => void }) {
  const [name, setName] = useState(chat.name);
  const [phone, setPhone] = useState(chat.phone ?? '');
  return (
    <Frame title="Изменить контакт" onClose={onClose} action={{ label: 'Сохранить', disabled: !name.trim(), run: () => onSave({ name, phone }) }}>
      <FrameLineField label="Имя" value={name} maxLength={40} autoComplete="off" name="contact-name"
        onChange={(e) => setName(e.target.value)} placeholder="Имя и фамилия" />
      <FrameLineField label="Телефон" type="tel" autoComplete="off" name="contact-phone" value={phone} maxLength={20}
        onChange={(e) => setPhone(e.target.value)} placeholder="+7 (900) 000-00-00" />
    </Frame>
  );
}

const GIFTS = [
  { emoji: '🌿', name: 'Растение' },
  { emoji: '📖', name: 'Книга' },
  { emoji: '🍵', name: 'Чай' },
  { emoji: '🕯️', name: 'Свеча' },
  { emoji: '🧸', name: 'Игрушка' },
  { emoji: '💐', name: 'Цветы' },
];

/** Подарок: выбирается значок, в чат уходит сообщение с ним */
export function GiftSheet({ onSend, onClose }: { onSend: (text: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const gift = picked === null ? null : GIFTS[picked];
  return (
    <Frame
      title="Отправить подарок"
      onClose={onClose}
      action={{ label: 'Отправить', disabled: !gift, run: () => gift && onSend(`🎁 Подарок: ${gift.emoji} ${gift.name}`) }}
    >
      <section className="sheet__card frame-card">
        <div className="ct-gifts" role="group" aria-label="Подарки">
          {GIFTS.map((g, i) => (
            <Button key={g.name} className="ct-gift" aria-pressed={picked === i} onClick={() => setPicked(i)}>
              <span className="ct-gift__emoji" aria-hidden="true">
                {g.emoji}
              </span>
              {g.name}
            </Button>
          ))}
        </div>
      </section>
    </Frame>
  );
}

const REASONS = ['Спам', 'Оскорбления', 'Мошенничество', 'Нарушение границ', 'Другое'];

/** Жалоба: причина чипсами и необязательный комментарий */
export function ReportSheet({ name, onClose }: { name: string; onClose: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState('');
  return (
    <Frame
      title="Пожаловаться"
      subtitle={name}
      onClose={onClose}
      cancel="Закрыть"
    >
      <section className="sheet__card frame-card">
        <p className="pf-note">Демоверсия. Жалоба не отправляется. При закрытии формы данные будут удалены.</p>
        <span className="frame-label">Причина</span>
        <div className="ct-chips" role="group" aria-label="Причина жалобы">
          {REASONS.map((r) => (
            <Button key={r} className="ct-chip" aria-pressed={reason === r} onClick={() => setReason(r)}>
              {r}
            </Button>
          ))}
        </div>
      </section>
      <FrameTextField label="Комментарий" rows={2} value={text} onChange={setText}
        placeholder="Что произошло (необязательно)" maxLength={500} />
    </Frame>
  );
}
