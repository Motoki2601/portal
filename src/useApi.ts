import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { useJapanDay } from './japanDay';

export const API = 'https://portal-commerce-api-3pcdbakkqa-an.a.run.app';

// The last result of each path, so that a screen opened again shows it at once while it is
// refreshed. Results stay in this page's memory only and belong to one sign-in: Firebase makes
// a new User object for the next one, which starts empty.
interface Entry { day: string; data: unknown; pending: Promise<unknown> | null }
const kept = new WeakMap<User, Map<string, Entry>>();

function keptData<T>(user: User | null, path: string, day: string) {
  const entry = user && kept.get(user)?.get(path);
  return entry?.day === day ? entry.data as T | null : null;
}

async function request(user: User, path: string) {
  const token = await user.getIdToken();
  const response = await fetch(API + path, {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'omit', redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error();
  return response.json() as Promise<unknown>;
}

/** Joins a request that is still running and otherwise asks again. A failure keeps the earlier result. */
export function loadApi(user: User, path: string, day: string): Promise<unknown> {
  const entries = kept.get(user) ?? new Map<string, Entry>();
  kept.set(user, entries);
  let entry = entries.get(path);
  if (entry?.day !== day) entries.set(path, entry = { day, data: null, pending: null });
  const current = entry;
  current.pending ??= request(user, path)
    .then(data => (current.data = data))
    .finally(() => { current.pending = null; });
  return current.pending;
}

/** Asks for nothing while the user is null. */
export function useApi<T>(user: User | null, path: string) {
  // A result belongs to the UID, path and day in Japan it was requested for. Comparing them
  // while rendering keeps another user's or yesterday's result off the screen from the first
  // render on, and a new day requests the data again.
  const day = useJapanDay();
  const key = JSON.stringify([user?.uid, path, day]);
  const [result, setResult] = useState(() => ({ key, data: keptData<T>(user, path, day), failed: false }));

  useEffect(() => {
    if (!user) return;
    let active = true;
    loadApi(user, path, day).then(
      data => { if (active) setResult({ key, data: data as T, failed: false }); },
      () => { if (active) setResult(previous => ({ key, data: previous.key === key ? previous.data : keptData<T>(user, path, day), failed: true })); },
    );
    return () => { active = false; };
  }, [user, path, day, key]);

  return result.key === key ? { data: result.data, failed: result.failed } : { data: keptData<T>(user, path, day), failed: false };
}
