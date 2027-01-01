import { Button } from '../Controls/Button';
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
  return <Frame title="Перед отправкой" onClose={onClose}
    action={{ label: 'Отправить', run: () => setError(onSend(items, caption.trim()) || '') }}>
    <div className="sheet__card frame-card chat-tools">
      {error && <span role="alert">{error}</span>}
      {items.map((file, i) => <div key={i} className="chat-tools__row">
        <Preview file={file} />
        {items.length > 1 && <Button aria-label={'Убрать ' + file.name} onClick={() => { setError(''); setItems(items.filter((_, n) => n !== i)); }}>×</Button>}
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
  const add = () => {
    save([text.trim(), ...items.filter(t => t !== text.trim())]);
    setText('');
  };
  return <Frame title="Быстрые ответы" onClose={onClose}
    cancel={false} action={{ label: 'Добавить шаблон', disabled: !text.trim(), run: add }}>
    {items.length > 0 && <div className="sheet__card chat-tools">
      {items.map(item => <div key={item} className="chat-tools__row">
        <Button onClick={() => insert(item)}><ProseText text={item} /></Button>
        <Button aria-label="Удалить шаблон" onClick={() => save(items.filter(t => t !== item))}>×</Button>
      </div>)}
    </div>}
    <div className="sheet__card frame-card chat-tools">
      <ProseInput className="frame-textarea" aria-label="Новый шаблон" placeholder="Новый шаблон" value={text} onChange={setText} />
      {failed && <span role="alert">Не удалось сохранить шаблоны в браузере</span>}
    </div>
  </Frame>;
}

function voiceRecorder(stream: MediaStream) {
  for (const mimeType of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus']) {
    if (!MediaRecorder.isTypeSupported?.(mimeType)) continue;
    try { return new MediaRecorder(stream, { mimeType }); }
    catch { /* Конкретное устройство может не поддерживать выбранный кодек. */ }
  }
  return new MediaRecorder(stream);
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
      const rec = recorder.current = voiceRecorder(stream);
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
  return <Frame title="Голосовое сообщение" onClose={onClose} cancel={false}
    action={{
      label: state === 'recording' ? 'Остановить · ' + seconds + ' с' : state === 'waiting' ? 'Подключение…' : 'Начать запись',
      disabled: state === 'waiting',
      run: () => state === 'recording' ? recorder.current?.stop() : void start(),
    }}>
    <p className="sheet__message" role={state === 'failed' ? 'alert' : undefined}>
      {state === 'failed' ? 'Проверьте доступ к микрофону и поддержку записи в браузере.'
        : 'Перед отправкой можно будет прослушать запись.'}
    </p>
  </Frame>;
}
