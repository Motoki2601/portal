import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';

const API = 'https://portal-commerce-api-3pcdbakkqa-an.a.run.app';

export function useApi<T>(user: User, path: string) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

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
        if (!controller.signal.aborted) setData(next);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [user, path]);

  return { data, failed };
}
