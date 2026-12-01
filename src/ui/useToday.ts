import { useEffect, useState } from 'preact/hooks';
import { addDays, keyToDate, today, type DayKey } from '../domain/dates';

/** Current local day that updates when the app returns from the background or passes midnight. */
export function useToday(): DayKey {
  const [t, setT] = useState(today());
  useEffect(() => {
    const check = () => setT((prev) => (today() !== prev ? today() : prev));
    const events = ['visibilitychange', 'focus', 'pageshow'];
    events.forEach((e) => (e === 'visibilitychange' ? document : window).addEventListener(e, check));
    const midnight = keyToDate(addDays(today(), 1));
    midnight.setHours(0, 0, 5, 0);
    const timer = setTimeout(check, Math.max(1000, midnight.getTime() - Date.now()));
    return () => { events.forEach((e) => (e === 'visibilitychange' ? document : window).removeEventListener(e, check)); clearTimeout(timer); };
  }, [t]);
  return t;
}
