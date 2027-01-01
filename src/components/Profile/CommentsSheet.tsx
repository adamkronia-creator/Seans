import { Button } from '../Controls/Button';
import { ProseText } from '../Prose/ProseText';
import { useState } from 'react';
import { addComment, removeComment, useProfile } from '../../data/profile';
import { Frame, FrameTextField } from '../Frame/Frame';
import { IconClose } from '../ChatParts/ChatIcons';

const timeOf = (at: number) => new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Комментарии к фото: список своих заметок и поле нового. Видны только вам */
export function CommentsSheet({ photoId, onClose }: { photoId: string; onClose: () => void }) {
  const photo = useProfile().photos.find((p) => p.id === photoId);
  const [text, setText] = useState('');
  const comments = photo?.comments ?? [];
  const send = () => {
    if (!text.trim()) return;
    addComment(photoId, text);
    setText('');
  };
  return (
    <Frame
      title="Комментарии"
      onClose={onClose}
      cancel="Закрыть" action={{ label: 'Отправить', disabled: !text.trim(), run: send }}
    >
      {comments.length > 0 ? (
        <section className="sheet__card pf-comments">
          <ul>
            {comments.map((c) => (
              <li key={c.id} className="pf-comment">
                <div className="pf-comment__body">
                  <p className="pf-comment__text"><ProseText text={c.text} /></p>
                  <p className="pf-comment__time">{timeOf(c.at)}</p>
                </div>
                <Button className="pf-comment__remove" aria-label="Удалить комментарий" onClick={() => removeComment(photoId, c.id)}>
                  <IconClose />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="pf-note">Комментариев пока нет. Заметки к фото видны только вам</p>
      )}
      <FrameTextField label="Новый комментарий" rows={1} value={text} onChange={setText}
        placeholder="Напишите комментарий" maxLength={500} />
    </Frame>
  );
}
