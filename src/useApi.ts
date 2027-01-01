import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { japanDay, useJapanDay } from './japanDay';

export const API = 'https://portal-commerce-api-3pcdbakkqa-an.a.run.app';

// The last result of each path, so that a screen opened again shows it at once while it is
// refreshed. Results stay in this page's memory only and belong to one sign-in: Firebase makes
// a new User object for the next one, which starts empty.
interface Entry { day: string; data: unknown; pending: Promise<unknown> | null; askedAt: number; puts: number }
const kept = new WeakMap<User, Map<string, Entry>>();
const putListeners = new Set<(user: User, path: string) => void>();

// Returning to an open page asks again only after this long: the API reuses most answers for as long.
const REUSE_MS = 5 * 60000;

function keptData<T>(user: User | null, path: string, day: string) {
  const entry = user && kept.get(user)?.get(path);
  return entry?.day === day ? entry.data as T | null : null;
}

async function send(user: User, path: string, seconds: number, body?: unknown) {
  const token = await user.getIdToken();
  return fetch(API + path, {
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
    ...(body !== undefined && { method: 'POST', body: JSON.stringify(body) }),
    cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(seconds * 1000),
  });
}

/** A save starts a clone and a push on the server, so it may take longer than a read. */
export const postApi = (user: User, path: string, body: unknown) => send(user, path, 60, body);

async function request(user: User, path: string) {
  const response = await send(user, path, 30);
  if (!response.ok) throw Error();
  return response.json() as Promise<unknown>;
}

/** Shows data that came another way, such as the answer to a save. */
export function putApi(user: User, path: string, data: unknown) {
  const entries = kept.get(user) ?? new Map<string, Entry>();
  kept.set(user, entries);
  const entry = entries.get(path);
  const day = japanDay(Date.now());
  // A request that is still running began before this, so its answer may be older and is dropped.
  if (entry?.day === day) Object.assign(entry, { data, askedAt: Date.now(), puts: entry.puts + 1 });
  else entries.set(path, { day, data, pending: null, askedAt: Date.now(), puts: 0 });
  putListeners.forEach(listener => listener(user, path));
}

/** Asks again without joining a request that is still running. */
export const refetchApi = async (user: User, path: string) => putApi(user, path, await request(user, path));

/** Joins a request that is still running and otherwise asks again. A failure keeps the earlier result. */
export function loadApi(user: User, path: string, day: string): Promise<unknown> {
  const entries = kept.get(user) ?? new Map<string, Entry>();
  kept.set(user, entries);
  let entry = entries.get(path);
  if (entry?.day !== day) entries.set(path, entry = { day, data: null, pending: null, askedAt: 0, puts: 0 });
  const current = entry;
  if (!current.pending) {
    current.askedAt = Date.now();
    const { puts } = current;
    current.pending = request(user, path)
      .then(data => current.puts === puts ? (current.data = data) : current.data, error => { current.askedAt = 0; throw error; })
      .finally(() => { current.pending = null; });
  }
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
    const load = () => void loadApi(user, path, day).then(
      data => { if (active) setResult({ key, data: data as T, failed: false }); },
      () => { if (active) setResult(previous => ({ key, data: previous.key === key ? previous.data : keptData<T>(user, path, day), failed: true })); },
    );
    // An app on the phone's home screen stays open for hours. On a new day the key changes instead.
    const onReturn = () => {
      if (document.visibilityState === 'hidden' || japanDay(Date.now()) !== day) return;
      const entry = kept.get(user)?.get(path);
      if (!entry || entry.pending || Date.now() - entry.askedAt >= REUSE_MS) load();
    };
    const onPut = (putUser: User, putPath: string) => {
      const data = putUser === user && putPath === path && keptData<T>(user, path, day);
      if (data) setResult({ key, data, failed: false });
    };
    load();
    putListeners.add(onPut);
    document.addEventListener('visibilitychange', onReturn);
    return () => { active = false; putListeners.delete(onPut); document.removeEventListener('visibilitychange', onReturn); };
  }, [user, path, day, key]);

  return result.key === key ? { data: result.data, failed: result.failed } : { data: keptData<T>(user, path, day), failed: false };
}
