import { createGithubClient } from './github';

const KEY = 'portal.github-token';
const listeners = new Set<() => void>();
let expired = false;

export const getToken = () => localStorage.getItem(KEY);
export const isExpired = () => expired;

function setToken(token: string | null, nextExpired = false) {
  if (token) localStorage.setItem(KEY, token);
  else localStorage.removeItem(KEY);
  expired = nextExpired;
  listeners.forEach(listener => listener());
}

export function subscribeToken(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export async function connect(token: string): Promise<void> {
  // Reading the actual data directory also checks the Contents permission.
  await createGithubClient(() => token).read('portal/wishlist.json');
  setToken(token);
}

export const disconnect = () => setToken(null);

export const github = createGithubClient(getToken, token => {
  if (getToken() === token) setToken(null, true);
});
