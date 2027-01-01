import Expenses from './Expenses';
import { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import Portal from './Portal';
import WishlistPage from './WishlistPage';
import RecipePage from './RecipePage';
import AlcoholPage from './AlcoholPage';
import ReadingShelf from './ReadingShelf';
import { keepBooksOf, loadBooks } from './readingRequest';
import Updates from './Updates';
import Insights from './Insights';
import Explainers from './Explainers';
import News from './News';
import Shell from './components/Shell';
import { menuOf } from './menu';
import type { View } from './types';
import { japanDay } from './japanDay';
import { loadApi } from './useApi';
import { startWishEdits } from './wishEdits';
import { hasSaved, keepSavedOf, save } from './saved';

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [view, setView] = useState<View>('today');
  const leavingTo = useRef<View | undefined>(undefined);
  const [saved] = useState(hasSaved);

  useEffect(() => onAuthStateChanged(auth, next => {
    keepBooksOf(next?.uid);
    setUser(next);
  }), []);

  // An effect, so that it runs after the screens of the previous user have stopped writing.
  useEffect(() => {
    if (user === undefined) return;
    keepSavedOf(user?.uid);
    return startWishEdits(user);
  }, [user]);

  // Fetch the lists while the home screen is shown, so that they open without a wait. The others
  // follow the reading log, so that they do not slow down the home screen. Each page asks again
  // when it is opened, so a failure here needs no message.
  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadBooks(user).catch(() => {}).then(() => {
      if (!active) return;
      for (const path of ['/life/wishlist', '/life/recipes', '/life/alcohols'] as const) {
        loadApi(user, path, japanDay(Date.now())).then(data => { if (active) save(user.uid, path, data); }, () => {});
      }
    });
    return () => { active = false; };
  }, [user]);

  // A history entry per menu, so the mobile swipe-back gesture (and the Android back button)
  // returns to the menu seen before instead of leaving the site. Tabs replace the entry.
  useEffect(() => {
    history.replaceState({ view: 'today' }, '');
    const onPopState = (e: PopStateEvent) => {
      const next = leavingTo.current;
      leavingTo.current = undefined;
      if (next) history.replaceState({ view: next }, '');
      setView(next ?? (e.state?.view as View) ?? 'today');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openView = (next: View) => {
    if (menuOf(next) === menuOf(view) && history.state?.explainer) {
      // An open page has an entry of its own. Go back to the entry of the menu, then show the tab there.
      if (!leavingTo.current) history.back();
      leavingTo.current = next;
      setView(next);
    } else if (next !== view) {
      leavingTo.current = undefined;
      if (menuOf(next) === menuOf(view)) history.replaceState({ view: next }, '');
      else history.pushState({ view: next }, '');
      setView(next);
    }
    window.scrollTo(0, 0);
  };

  const kept = (current: User | null) => {
    const key = current?.uid ?? 'checking';
    return view === 'today' ? <Portal key={key} user={current} onOpen={openView} />
      : view === 'wishlist' ? <WishlistPage key={key} user={current} />
      : view === 'food' ? <RecipePage key={key} user={current} />
      : view === 'alcohol' ? <AlcoholPage key={key} user={current} />
      : view === 'reading' ? <ReadingShelf key={key} user={current} />
      : null;
  };

  // Someone was signed in at the last visit: show what was kept while the login is checked.
  if (user === undefined && saved) {
    return (
      <Shell view={view} onNavigate={openView} onSignOut={() => void signOut(auth)}>
        {kept(null) ?? <p role="status" className="px-4 py-6 text-muted">読み込み中…</p>}
      </Shell>
    );
  }

  if (user === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <p role="status" className="text-muted">読み込み中…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6">
        <h1 className="text-[1.75rem] font-bold">PORTAL</h1>
        <button type="button" onClick={() => signInWithPopup(auth, googleProvider)} className="btn btn-solid px-8">
          Googleでログイン
        </button>
      </main>
    );
  }

  return (
    <Shell view={view} onNavigate={openView} onSignOut={() => void signOut(auth)}>
      {view === 'updates' ? <Updates key={user.uid} user={user} />
        : view === 'expenses' ? <Expenses key={user.uid} user={user} />
        : view === 'insights' ? <Insights key={user.uid} user={user} />
        : view === 'explainers' ? <Explainers key={user.uid} user={user} />
        : view === 'news' ? <News key={user.uid} user={user} />
        : kept(user)}
    </Shell>
  );
}
