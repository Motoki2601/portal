import type { User } from 'firebase/auth';
import { auth } from './firebase';
import { save, savedOf } from './saved';
import { parseReadingLog, type ReadingBook } from './readingLog';

// Lets the home screen fetch the reading log before the shelf is opened. The books stay in this
// page's memory only, and only for the user who is signed in.
let kept: { uid: string; books: ReadingBook[] | null; pending: Promise<ReadingBook[]> | null } | null = null;

// Call this whenever the signed-in user changes: books of anyone else are dropped.
export function keepBooksOf(uid: string | undefined) {
  if (kept?.uid !== uid) kept = null;
}

export function keptBooks(uid: string) {
  return kept?.uid === uid ? kept.books : null;
}

async function fetchBooks(user: User) {
  const token = await user.getIdToken();
  if (auth.currentUser?.uid !== user.uid) throw Error();
  const response = await fetch('https://portal-commerce-api-3pcdbakkqa-an.a.run.app/life/reading', {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'omit', redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok || auth.currentUser?.uid !== user.uid) throw Error();
  const { content } = await response.json() as { content: string };
  const books = parseReadingLog(content);
  save(user.uid, '/life/reading', { content });
  return books;
}

/** The books of the last visit, or null. */
export function savedBooks(uid: string | undefined) {
  const saved = savedOf<{ content: string }>(uid, '/life/reading');
  try { return saved && parseReadingLog(saved.content); } catch { return null; }
}

// Joins a request that is still running and otherwise asks again. A failure keeps earlier books.
export function loadBooks(user: User): Promise<ReadingBook[]> {
  if (kept?.uid !== user.uid) kept = { uid: user.uid, books: null, pending: null };
  const entry = kept;
  entry.pending ??= fetchBooks(user)
    .then(books => (entry.books = books))
    .finally(() => { entry.pending = null; });
  return entry.pending;
}
