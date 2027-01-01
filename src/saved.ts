import type { User } from 'firebase/auth';
import { useEffect, useMemo } from 'react';
import { auth } from './firebase';
import { useApi } from './useApi';

// The last schedule, supplies and lists stay on this device, so that the home screen and the lists
// have something to show the moment they are opened, even before the login has been checked. Nothing
// else is kept here (see specs/004-instant-today); wishEdits.ts keeps unsaved changes to the
// wishlist. Signing out, or another user signing in, removes it.
// Change the number when the shape of the kept data changes.
const KEY = 'portal-today:1';
type Path = '/calendar/events' | '/life/supplies' | '/life/reading' | '/life/wishlist' | '/life/recipes' | '/life/alcohols';
interface Saved { uid: string; results: Partial<Record<Path, unknown>> }

function read(): Saved | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return saved?.uid && saved.results ? saved : null;
  } catch {
    return null; // Storage can be unavailable or broken; the screen then waits for the API.
  }
}

/** Keeps nothing for a user who has signed out meanwhile: an answer can arrive after the removal. */
export function save(uid: string, path: Path, data: unknown) {
  if (auth.currentUser?.uid !== uid) return;
  const saved = read();
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ uid, results: { ...(saved?.uid === uid ? saved.results : {}), [path]: data } }));
  } catch { /* The next visit waits for the API. */ }
}

export const hasSaved = () => read() !== null;

/** Call this once the login is known: only the signed-in user's data may stay. */
export function keepSavedOf(uid: string | undefined) {
  if (read()?.uid === uid) return;
  try { window.localStorage.removeItem(KEY); } catch { /* Nothing can be kept there either. */ }
}

/** What is kept for this user, or for the user of the last visit while the login is checked. */
export function savedOf<T>(uid: string | undefined, path: Path) {
  const saved = read();
  return saved && (!uid || saved.uid === uid) ? (saved.results[path] ?? null) as T | null : null;
}

/** Like useApi, but shows the data of the last visit until the new one arrives. The user is null while the login is checked. */
export function useSavedApi<T>(user: User | null, path: Path) {
  const { data, failed } = useApi<T>(user, path);
  const uid = user?.uid;
  // Read once each time the data is missing, not at every drawing: the lists are long. It goes missing again on a new day.
  const missing = data === null;
  const last = useMemo(() => missing ? savedOf<T>(uid, path) : null, [uid, path, missing]);
  useEffect(() => { if (uid && data) save(uid, path, data); }, [uid, path, data]);
  if (data) return { data, failed, previous: false };
  return { data: last, failed, previous: last !== null };
}
