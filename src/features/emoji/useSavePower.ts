import { useEffect, useState } from 'react';

interface Battery extends EventTarget { charging: boolean; level: number }
const device = navigator as Navigator & {
  getBattery?: () => Promise<Battery>;
  connection?: EventTarget & { saveData?: boolean };
};

// Ограничиваем фоновые анимации только в сетке. Просмотр по удержанию остаётся доступен.
export function useSavePower() {
  const [limited, setLimited] = useState(!!device.connection?.saveData);
  useEffect(() => {
    let battery: Battery | undefined;
    let active = true;
    const update = () => setLimited(!!device.connection?.saveData ||
      (!!battery && !battery.charging && battery.level <= 0.15));
    device.connection?.addEventListener?.('change', update);
    void device.getBattery?.().then(status => {
      if (!active) return;
      battery = status;
      battery.addEventListener('chargingchange', update);
      battery.addEventListener('levelchange', update);
      update();
    }).catch(() => {});
    return () => {
      active = false;
      device.connection?.removeEventListener?.('change', update);
      battery?.removeEventListener('chargingchange', update);
      battery?.removeEventListener('levelchange', update);
    };
  }, []);
  return limited;
}
