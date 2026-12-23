import { useId, type ReactNode } from 'react';
import './ChatEmpty.css';

type Scene = 'variant' | 'folder' | 'message' | 'history' | 'note' | 'info' | 'test' | 'task' | 'archive' | 'event' | 'search';

export function Illustration({ scene }: { scene: Scene }) {
  const id = useId();
  const blue = `url(#${id}-blue)`;
  const paper = `url(#${id}-paper)`;
  const coral = `url(#${id}-coral)`;
  const drawing = () => {
    switch (scene) {
      case 'variant':
        return <>
          <rect x="41" y="13" width="57" height="70" rx="9" fill="#87caff" transform="rotate(12 70 48)"/>
          <g transform="rotate(-9 56 50)">
            <rect x="25" y="12" width="61" height="76" rx="10" fill={blue}/>
            <rect x="31" y="18" width="49" height="64" rx="6" fill={paper}/>
            <path d="M41 32H68M41 44H62M41 56H53" stroke="#71b4f7" strokeWidth="5"/>
          </g>
          <circle cx="87" cy="68" r="22" fill={coral} stroke="white" strokeWidth="3"/>
          <path d="M77 61H97M84 57H90M79 65L80 76Q80 79 83 79H91Q94 79 94 76L95 65M85 66V73M89 66V73" fill="none" stroke="white" strokeWidth="2.5"/>
        </>;
      case 'folder':
        return <g transform="rotate(-6 64 52)">
          <path d="M21 33Q21 23 31 23H49L58 32H98Q106 32 106 41V76H21Z" fill="#3774de"/>
          <g transform="rotate(15 68 48)">
            <rect x="43" y="14" width="54" height="59" rx="7" fill={coral}/>
            <rect x="49" y="21" width="42" height="39" rx="4" fill="white"/>
          </g>
          <rect x="30" y="32" width="61" height="45" rx="6" fill={paper}/>
          <path d="M39 40H67" stroke="#8fcaff" strokeWidth="4"/>
          <path d="M17 53Q16 45 25 45H105Q113 45 111 54L105 79Q104 85 96 85H32Q25 85 23 78Z" fill={blue}/>
          <path d="M55 62H74" stroke="white" strokeWidth="5"/>
          <circle cx="96" cy="76" r="14" fill="#26c4a8" stroke="white" strokeWidth="3"/>
          <path d="M90 76L94 80L102 71" fill="none" stroke="white" strokeWidth="3.5"/>
        </g>;
      case 'message':
        return <>
          <path d="M12 65C5 82 40 84 39 69S14 74 28 85Q46 98 68 72" fill="none" stroke="#52aaf4" strokeWidth="2.5" strokeDasharray="4 6" />
          <path d="M26 39L112 10Q118 8 116 15L92 83Q90 88 85 84L61 65L46 77L45 51L25 45Q19 42 26 39" fill={blue}/>
          <path d="M45 51L107 17L54 58L46 77Z" fill="#b9e8ff"/>
          <path d="M46 77L54 58L61 65Z" fill="#3661d1"/>
          <path d="M26 39L112 10L45 51L25 45Q19 42 26 39" fill={paper}/>
          <path d="M75 48C68 37 56 50 75 60C94 50 82 37 75 48" fill="white"/>
        </>;
      case 'event':
        return <g transform="rotate(12 64 50)">
          <circle cx="64" cy="17" r="8" fill={coral}/>
          <circle cx="64" cy="74" r="12" fill="#ffb745"/>
          <path d="M27 67Q38 58 38 42A26 26 0 0 1 90 42Q90 58 101 67Q107 76 96 76H32Q21 76 27 67" fill={blue}/>
          <path d="M47 41Q48 30 58 27" stroke="white" strokeWidth="5" fill="none"/>
          <circle cx="89" cy="24" r="13" fill={coral} stroke="white" strokeWidth="3"/>
        </g>;
      case 'archive':
        return <>
          <rect x="28" y="33" width="72" height="51" rx="10" fill={blue}/>
          <rect x="23" y="24" width="82" height="19" rx="6" fill={paper} stroke="#8acbff" strokeWidth="2"/>
          <path d="M55 55H73" stroke="white" strokeWidth="6"/>
          <path d="M64 9V30M55 22L64 31L73 22" fill="none" stroke="#427dea" strokeWidth="6"/>
        </>;
      case 'search':
        return <>
          <path d="M76 60L98 82" stroke={blue} strokeWidth="14"/>
          <circle cx="55" cy="40" r="29" fill={paper} stroke={blue} strokeWidth="9"/>
          <path d="M42 35Q45 27 53 26" stroke="white" strokeWidth="6" fill="none"/>
        </>;
      case 'history':
        return <>
          <rect x="24" y="18" width="73" height="62" rx="12" fill={blue}/>
          <path d="M24 37H97V68Q97 80 85 80H36Q24 80 24 68Z" fill={paper}/>
          <path d="M42 12V24M78 12V24" stroke="#4366c6" strokeWidth="7"/>
          <path d="M39 50H55M39 62H48" stroke="#70baff" strokeWidth="6"/>
          <circle cx="86" cy="66" r="22" fill={coral} stroke="white" strokeWidth="3"/>
          <path d="M86 54V66L94 71" stroke="white" strokeWidth="4" fill="none"/>
        </>;
      case 'info':
        return <g transform="rotate(-7 64 50)">
          <rect x="20" y="23" width="88" height="59" rx="11" fill={blue}/>
          <rect x="51" y="13" width="26" height="16" rx="6" fill={paper}/>
          <circle cx="45" cy="46" r="10" fill={paper}/>
          <path d="M29 70C30 52 60 52 61 70Z" fill="white"/>
          <path d="M72 46H95M72 58H87" stroke="white" strokeWidth="5"/>
        </g>;
      default:
        return <g transform="rotate(-7 64 50)">
          <rect x="30" y="10" width="63" height="78" rx="10" fill={blue}/>
          <rect x="36" y="16" width="51" height="65" rx="6" fill={paper}/>
          {scene === 'test' && <rect x="48" y="7" width="27" height="15" rx="5" fill={coral}/>}
          <path d="M46 34H76M46 46H70M46 58H61" stroke="#71b4f7" strokeWidth="5"/>
          {scene === 'note' ? <g transform="rotate(42 84 54)">
            <rect x="77" y="22" width="15" height="54" rx="5" fill={coral}/>
            <path d="M77 73H92L84.5 87Z" fill="#f3b975"/>
            <path d="M77 33H92" stroke="white" strokeWidth="4"/>
          </g> : <>
            <circle cx="87" cy="68" r="20" fill={scene === 'task' ? '#29c4ae' : blue} stroke="white" strokeWidth="3"/>
            <path d="M77 68L84 75L97 61" stroke="white" strokeWidth="5" fill="none"/>
          </>}
        </g>;
    }
  };
  return (
    <svg className="chat-empty__art" viewBox="0 0 128 100" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={`${id}-blue`} x2="0.7" y2="1"><stop stopColor="#69dcff"/><stop offset="1" stopColor="#3874ed"/></linearGradient>
        <linearGradient id={`${id}-paper`} x2="0.4" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#b9dcff"/></linearGradient>
        <linearGradient id={`${id}-coral`} x2="0.6" y2="1"><stop stopColor="#ffc267"/><stop offset="1" stopColor="#ff617a"/></linearGradient>
      </defs>
      <ellipse cx="64" cy="54" rx="51" ry="38" fill="#60baff" opacity=".14"/>
      <path d="M15 20Q22 20 22 11Q22 20 30 20Q22 20 22 29Q22 20 15 20" fill="#ffbc47"/>
      <circle cx="111" cy="63" r="3" fill="#58c7ff"/>
      <circle cx="40" cy="9" r="2" fill="#79acff"/>
      {drawing()}
    </svg>
  );
}

export function ChatEmpty({ scene, title, text, onGreet, children }: {
  scene: Scene;
  title: string;
  text?: string;
  onGreet?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="chat-empty" data-search-empty={scene === 'search' || undefined} role="status">
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {onGreet ? (
        <button type="button" className="chat-empty__greet" aria-label="Вставить приветствие в поле сообщения" onClick={onGreet}>
          <Illustration scene={scene} />
        </button>
      ) : <Illustration scene={scene} />}
      {children}
    </div>
  );
}
