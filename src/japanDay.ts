import { useEffect, useState } from 'react';

const DAY = 86400000;
const JST = 9 * 3600000;

/** YYYY-MM-DD in Japan, whatever the time zone of the device. */
export const japanDay = (time: number) => new Date(time + JST).toISOString().slice(0, 10);

/** Today in Japan. Changes at midnight while the page is visible, or when a hidden page returns. */
export function useJapanDay() {
  const [day, setDay] = useState(() => japanDay(Date.now()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // Timers stop while a computer sleeps, so look at the clock at least once a minute.
    const wait = () => { timer = setTimeout(check, Math.min(60000, DAY - (Date.now() + JST) % DAY)); };
    const check = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'hidden') return;
      setDay(japanDay(Date.now()));
      wait();
    };
    wait();
    document.addEventListener('visibilitychange', check);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', check); };
  }, []);

  return day;
}
