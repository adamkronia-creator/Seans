import { useEffect, useRef, useState } from 'react';
import { useLayer } from './layer';

interface Recognition {
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function useDictation(insert: (text: string) => void, readOnly: boolean) {
  const { top } = useLayer();
  const disabled = readOnly || !top;
  const recognition = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState('');
  const insertLatest = useRef(insert);
  insertLatest.current = insert;

  useEffect(() => {
    if (disabled) setListening(false);
    return () => {
      const session = recognition.current;
      if (!session) return;
      recognition.current = null;
      session.onspeechstart = session.onspeechend = session.onend = session.onerror = session.onresult = null;
      session.abort();
    };
  }, [disabled]);

  const toggleMic = () => {
    if (disabled) return;
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const { SpeechRecognition, webkitSpeechRecognition } = window as SpeechWindow;
    const Speech = SpeechRecognition ?? webkitSpeechRecognition;
    if (!Speech) {
      setNotice('В этом браузере диктовка недоступна');
      return;
    }
    const session = new Speech();
    recognition.current = session;
    session.lang = 'ru-RU';
    session.onspeechstart = () => setSpeaking(true);
    session.onspeechend = () => setSpeaking(false);
    session.onresult = (event) => insertLatest.current(event.results[0]?.[0]?.transcript.trim() ?? '');
    session.onerror = ({ error }) => {
      if (error === 'aborted') return;
      setNotice(error === 'not-allowed' ? 'Разрешите доступ к микрофону' : 'Не удалось распознать речь. Попробуйте ещё раз.');
    };
    session.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    try {
      setSpeaking(false);
      session.start();
      setNotice('');
      setListening(true);
    } catch {
      recognition.current = null;
      setNotice('Не удалось начать диктовку');
    }
  };

  return { listening, speaking, notice, setNotice, toggleMic };
}
