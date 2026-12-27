import { useState } from 'react';
import { Avatar } from '../../components/Avatar/Avatar';
import { Frame, FrameTextField } from '../../components/Frame/Frame';
import { TabBarAction } from '../../components/TabBar/useTabAction';
import { IconPencil } from '../../components/Profile/ProfileIcons';
import { RemoveSheet } from '../../components/Profile/ProfileSheets';
import { ProseText } from '../../components/Prose/ProseText';
import { avatarSrcOf, useProfile } from '../../data/profile';
import dawn from '../../assets/bg-dawn.webp';

type Feed = 'posts' | 'articles';
interface Entry {
  id: string;
  title: string;
  text: string;
}

const examples: Record<Feed, Entry> = {
  posts: {
    id: 'example',
    title: '',
    text: 'Сегодня по пути в кабинет я оставил наушники в кармане. Впервые за неделю услышал, как поют птицы у дома. А что вы заметили во время последней прогулки?',
  },
  articles: {
    id: 'example',
    title: 'Как подготовиться к первой встрече с психологом',
    text: 'Иногда самое сложное — понять, с чего начать разговор. Попробуйте вспомнить один недавний момент, после которого вам захотелось обратиться за помощью. Что произошло? Что вы тогда почувствовали?\nЕсли подобрать слова трудно, так и скажите на встрече. Можно начать с вопросов к специалисту. Например, как проходит консультация, что останется между вами и как вы вместе будете оценивать изменения.',
  },
};

function readFeed(kind: Feed): Entry[] {
  try {
    const data = JSON.parse(localStorage.getItem('seans.profile.' + kind) ?? 'null');
    if (Array.isArray(data)) return data.filter(item => item && typeof item.id === 'string'
      && typeof item.title === 'string' && typeof item.text === 'string');
  } catch {
    // Без доступа к хранилищу всё ещё можно посмотреть пример.
  }
  return [examples[kind]];
}

export function ProfileFeed({ kind, active }: { kind: Feed; active: boolean }) {
  const profile = useProfile();
  const article = kind === 'articles';
  const create = article ? 'Написать статью' : 'Написать пост';
  const edit = article ? 'Редактировать статью' : 'Редактировать пост';
  const remove = article ? 'Удалить статью' : 'Удалить пост';
  const [entries, setEntries] = useState(() => readFeed(kind));
  const [draft, setDraft] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(false);
  const close = () => {
    setDraft(null);
    setDeleting(false);
    setError(false);
  };
  const save = (next: Entry[]) => {
    try {
      localStorage.setItem('seans.profile.' + kind, JSON.stringify(next));
      setEntries(next);
      close();
    } catch {
      setDeleting(false);
      setError(true);
    }
  };

  return (
    <>
      {active && <TabBarAction icon={article ? 'write-article' : 'write-post'} label={create} disabled={false}
        onClick={() => setDraft({ id: '', title: '', text: '' })} />}
      {!entries.length && <p className="profile__card profile__empty">{article ? 'Пока нет статей' : 'Пока нет постов'}</p>}
      {entries.map(entry => (
        <article className="profile__card profile-entry" key={entry.id}>
          <header className="profile__card-head">
            <Avatar src={avatarSrcOf(profile)} size={40} />
            <div className="profile-entry__author">
              <strong>{profile.name.trim() || 'Ваше имя'}</strong>
              {entry.id === 'example' ? 'Пример' : 'На этом устройстве'}
            </div>
            <button type="button" className="profile__card-button" aria-label={edit} onClick={() => setDraft(entry)}>
              <IconPencil />
            </button>
          </header>
          {!article && entry.id === 'example' && <img src={dawn} alt="" />}
          {article && <h2>{entry.title}</h2>}
          <div className="profile-entry__text"><ProseText text={entry.text} /></div>
        </article>
      ))}
      {draft && (deleting ? (
        <RemoveSheet title={remove + '?'} text="Восстановить запись будет нельзя." confirm="Удалить"
          onClose={() => setDeleting(false)} onConfirm={() => save(entries.filter(item => item.id !== draft.id))} />
      ) : (
        <Frame title={draft.id ? edit : create} onClose={close} footer={
          <>
            <button type="button" className="sheet__button" onClick={close}>Отмена</button>
            <button type="button" className="sheet__button sheet__button--primary"
              disabled={!draft.text.trim() || (article && !draft.title.trim())}
              onClick={() => {
                const entry = { ...draft, title: draft.title.trim(), text: draft.text.trim() };
                if (!entry.id || entry.id === 'example') entry.id = String(Date.now());
                save(draft.id ? entries.map(item => item.id === draft.id ? entry : item) : [entry, ...entries]);
              }}>Сохранить</button>
          </>
        }>
          {article && <FrameTextField label="Заголовок" value={draft.title} maxLength={150}
            onChange={title => setDraft({ ...draft, title })} rows={1} placeholder="Название статьи" />}
          <FrameTextField label="Текст" value={draft.text} rows={5} maxLength={article ? 20000 : 4000}
            onChange={text => setDraft({ ...draft, text })} placeholder={article ? 'Текст статьи' : 'Что нового?'} />
          <p className="pf-confirm">{error ? 'Не удалось сохранить изменения. Проверьте свободное место.' : 'Запись сохранится только в этом браузере.'}</p>
          {draft.id && <button type="button" className="sheet__card pf-remove" onClick={() => setDeleting(true)}>{remove}</button>}
        </Frame>
      ))}
    </>
  );
}
