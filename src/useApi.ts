import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { useJapanDay } from './japanDay';

export const API = 'https://portal-commerce-api-3pcdbakkqa-an.a.run.app';

export function useApi<T>(user: User, path: string) {
  // A result belongs to the UID, path and day in Japan it was requested for. Comparing them
  // while rendering keeps another user's or yesterday's result off the screen from the first
  // render on, and a new day requests the data again.
  const key = JSON.stringify([user.uid, path, useJapanDay()]);
  const [result, setResult] = useState({ key, data: null as T | null, failed: false });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const token = await user.getIdToken();
        const response = await fetch(API + path, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'omit', redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
        });
        if (!response.ok) throw Error();
        const next = await response.json() as T;
        if (!controller.signal.aborted) setResult({ key, data: next, failed: false });
      } catch {
        if (!controller.signal.aborted) setResult(previous => ({ key, data: previous.key === key ? previous.data : null, failed: true }));
      }
    }
    void load();
    return () => controller.abort();
  }, [user, path, key]);

  return result.key === key ? { data: result.data, failed: result.failed } : { data: null, failed: false };
}
