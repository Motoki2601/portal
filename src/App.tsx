import { useState, useEffect, useSyncExternalStore } from 'react';
import { getToken, isExpired, subscribeToken } from './session';
import ConnectPage from './ConnectPage';
import MigrationPage from './MigrationPage';
import Portal from './Portal';
import WishlistPage from './WishlistPage';
import RecipePage from './RecipePage';
import BooksPage from './BooksPage';
import ReadingShelf from './ReadingShelf';

type View = 'portal' | 'wishlist' | 'recipes' | 'books' | 'reading-shelf' | 'migration';

export default function App() {
  const token = useSyncExternalStore(subscribeToken, getToken);
  const [view, setView] = useState<View>('portal');

  // Push a history entry per sub-view so the mobile swipe-back gesture
  // (and the Android back button) returns to the portal instead of
  // leaving the site entirely.
  useEffect(() => {
    history.replaceState({ view: 'portal' }, '');
    const onPopState = (e: PopStateEvent) => {
      setView((e.state?.view as View) ?? 'portal');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openView = (next: Exclude<View, 'portal'>) => {
    history.pushState({ view: next }, '');
    setView(next);
  };

  const goBack = () => history.back();

  if (!token) return <ConnectPage expired={isExpired()} />;

  if (view === 'wishlist') {
    return <WishlistPage onBack={goBack} />;
  }

  if (view === 'recipes') {
    return <RecipePage onBack={goBack} />;
  }

  if (view === 'books') {
    return <BooksPage onBack={goBack} onOpenReadingShelf={() => openView('reading-shelf')} />;
  }

  if (view === 'reading-shelf') {
    return <ReadingShelf onBack={goBack} />;
  }

  if (view === 'migration') {
    return <MigrationPage onBack={goBack} />;
  }

  return (
    <Portal
      onOpenWishlist={() => openView('wishlist')}
      onOpenRecipes={() => openView('recipes')}
      onOpenBooks={() => openView('books')}
      onOpenMigration={() => openView('migration')}
    />
  );
}
