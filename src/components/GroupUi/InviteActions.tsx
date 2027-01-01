import { Button } from '../Controls/Button';
import { CopyIcon } from '../CopyIcon/CopyIcon';
import { IconShareLine } from './GroupIcons';

export function InviteActions({ onCopy, onShare }: { onCopy: () => void; onShare: () => void }) {
  return (
    <div className="gu-invite__btns">
      <Button className="gu-invite__btn" onClick={onCopy}><CopyIcon /> Скопировать</Button>
      <Button className="gu-invite__btn" onClick={onShare}><IconShareLine /> Поделиться</Button>
    </div>
  );
}
