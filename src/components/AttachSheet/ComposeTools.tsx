import { ProseText } from '../Prose/ProseText';
import { useEffect, useRef, useState } from 'react';
import { Frame } from '../Frame/Frame';
import { ProseInput } from '../Prose/ProseInput';

type Close = { onClose: () => void };
function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const link = URL.createObjectURL(file);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  if (file.type.startsWith('image/')) return url ? <img src={url} alt={file.name} /> : null;
  if (file.type.startsWith('audio/')) return url ? <audio controls src={url} /> : null;
  return <span>{file.name} · {Math.ceil(file.size / 1024)} КБ</span>;
}

export function MediaReview({ files, onSend, onClose }: Close & {
  files: File[]; onSend: (files: File[], caption: string) => string | void;
}) {
  const [caption, setCaption] = useState('');
  const [items, setItems] = useState(files);
  const [error, setError] = useState('');
  return <Frame title="Перед отправкой" onClose={onClose} footer={<>
    <button className="sheet__button" onClick={onClose}>Отмена</button>
    <button className="sheet__button sheet__button--primary" onClick={() => setError(onSend(items, caption.trim()) || '')}>Отправить</button>
  </>}>
    <div className="sheet__card frame-card chat-tools">
      {error && <span role="alert">{error}</span>}
      {items.map((file, i) => <div key={i} className="chat-tools__row">
        <Preview file={file} />
        {items.length > 1 && <button aria-label={'Убрать ' + file.name} onClick={() => { setError(''); setItems(items.filter((_, n) => n !== i)); }}>×</button>}
      </div>)}
      <ProseInput className="frame-textarea" aria-label="Подпись" placeholder={items.length > 1 ? 'Подпись к первому вложению' : 'Добавить подпись'} value={caption} onChange={setCaption} />
    </div>
  </Frame>;
}

const repliesKey = 'seans-replies-v1';
function readReplies(): string[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(repliesKey) ?? 'null');
    if (Array.isArray(saved)) return saved.filter(t => typeof t === 'string');
  } catch { /* недоступно хранилище вкладки */ }
  return ['Здравствуйте! Как вы себя чувствуете?', 'Спасибо, обсудим это на встрече.', 'Подтвердите, пожалуйста, время нашей встречи.'];
}

export function Replies({ onClose, insert }: Close & { insert: (text: string) => void }) {
  const [items, setItems] = useState(readReplies);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const save = (next: string[]) => {
    setItems(next);
    try { sessionStorage.setItem(repliesKey, JSON.stringify(next)); }
    catch { setFailed(true); }
  };
  return <Frame title="Быстрые ответы" onClose={onClose}>
    <div className="sheet__card frame-card chat-tools">
      {items.map(item => <div key={item} className="chat-tools__row">
        <button onClick={() => insert(item)}><ProseText text={item} /></button>
        <button aria-label="Удалить шаблон" onClick={() => save(items.filter(t => t !== item))}>×</button>
      </div>)}
      <ProseInput className="frame-textarea" aria-label="Новый шаблон" placeholder="Новый шаблон" value={text} onChange={setText} />
      <button className="sheet__button" disabled={!text.trim()} onClick={() => {
        save([text.trim(), ...items.filter(t => t !== text.trim())]);
        setText('');
      }}>Добавить шаблон</button>
      {failed && <span role="alert">Не удалось сохранить шаблоны в браузере</span>}
    </div>
  </Frame>;
}

export function VoiceCapture({ onClose, review }: Close & { review: (file: File) => void }) {
  const recorder = useRef<MediaRecorder>();
  const alive = useRef(true);
  const [state, setState] = useState<'idle' | 'waiting' | 'recording' | 'failed'>('idle');
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      recorder.current?.stream.getTracks().forEach(t => t.stop());
    };
  }, []);
  useEffect(() => {
    if (state !== 'recording') return;
    const start = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 500);
    return () => clearInterval(id);
  }, [state]);
  async function start() {
    setState('waiting');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) return stream.getTracks().forEach(t => t.stop());
      const rec = recorder.current = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        rec.stream.getTracks().forEach(t => t.stop());
        if (!alive.current || recorder.current !== rec) return;
        if (!chunks.length) return setState('failed');
        const type = rec.mimeType || chunks[0].type;
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        review(new File(chunks, 'Голосовое сообщение.' + ext, { type }));
      };
      rec.onerror = () => {
        rec.stream.getTracks().forEach(t => t.stop());
        recorder.current = undefined;
        if (alive.current) setState('failed');
      };
      rec.start();
      setSeconds(0);
      setState('recording');
    } catch {
      stream?.getTracks().forEach(t => t.stop());
      if (alive.current) setState('failed');
    }
  }
  return <Frame title="Голосовое сообщение" onClose={onClose}>
    <div className="sheet__card frame-card chat-tools">
      {state === 'failed' && <span role="alert">Проверьте доступ к микрофону и поддержку записи в браузере.</span>}
      <button className="sheet__button sheet__button--primary" disabled={state === 'waiting'}
        onClick={() => state === 'recording' ? recorder.current?.stop() : void start()}>
        {state === 'recording' ? 'Остановить · ' + seconds + ' с' : state === 'waiting' ? 'Подключение…' : 'Начать запись'}
      </button>
    </div>
  </Frame>;
}
