import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCGFqbetUsuO0EbQZt9xDvZUFW3Yv27774',
  authDomain: 'wishlist-app-dcd2e.firebaseapp.com',
  projectId: 'wishlist-app-dcd2e',
  storageBucket: 'wishlist-app-dcd2e.firebasestorage.app',
  messagingSenderId: '961025790712',
  appId: '1:961025790712:web:92a2bb0d88606a531c610d',
  measurementId: 'G-HJQP0K5VE5',
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

/** One-time source for MigrationPage; null when a list was never saved. */
export async function readLegacyLists() {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  const read = async (collection: string): Promise<unknown[] | null> =>
    (await getDocFromServer(doc(db, 'users', user.uid, collection, 'data'))).data()?.items ?? null;
  const [wishlist, recipes, books] = await Promise.all([read('wishlist'), read('recipes'), read('books')]);
  await signOut(auth);
  return { wishlist, recipes, books };
}
