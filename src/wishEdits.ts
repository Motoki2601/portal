import type { User } from 'firebase/auth';
import { useCallback, useSyncExternalStore } from 'react';
import type { WishChanges, WishItem } from './types';
import { changesOf, fieldsOf, type WishFields } from './wishForm';
import { save } from './saved';
import { postApi, putApi, refetchApi } from './useApi';

// Changes to the wishlist that Life does not have yet (see specs/010-wishlist-edit). They are sent
// one at a time and stay on this device until they are saved, so that leaving the app loses none.
// Signing out, or another user signing in, removes them. Change the number when the shape changes.
const KEY = 'portal-wishlist-edits:1';
const PATH = '/life/wishlist';

export interface WishEdit {
  key: string;
  seen: WishItem; // For an added item, the item as it is shown until Life has it.
  add?: boolean;
  changes: WishChanges;
  state: 'waiting' | 'failed' | 'conflict'; // Only waiting ones are sent. The others wait for the user.
}
// `seen` follows the saves of earlier changes, and `before` stays what the form showed when it was opened.
export interface WishDraft { seen: WishItem; before: WishFields; fields: WishFields }
interface Kept { edits: WishEdit[]; draft: WishDraft | null }

const EMPTY: Kept = { edits: [], draft: null };

function read(uid: string): Kept {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    return kept?.uid === uid && Array.isArray(kept.edits) ? { edits: kept.edits, draft: kept.draft ?? null } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function remove() {
  try { window.localStorage.removeItem(KEY); } catch { /* Nothing can be kept there either. */ }
}

const isHidden = () => document.visibilityState === 'hidden';
const shown = () => new Promise<void>(resolve => {
  if (!isHidden()) { resolve(); return; }
  const check = () => { if (!isHidden()) { document.removeEventListener('visibilitychange', check); resolve(); } };
  document.addEventListener('visibilitychange', check);
});

class Store {
  kept: Kept;
  closed = false;
  private sending = false;
  private listeners = new Set<() => void>();
  private user: User;

  constructor(user: User) {
    this.user = user;
    this.kept = read(user.uid);
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };

  private set(next: Partial<Kept>) {
    if (this.closed) return;
    this.kept = { ...this.kept, ...next };
    if (!this.kept.edits.length && !this.kept.draft) remove();
    else try { window.localStorage.setItem(KEY, JSON.stringify({ uid: this.user.uid, ...this.kept })); } catch { /* Kept only while the app is open. */ }
    this.listeners.forEach(listener => listener());
  }

  openDraft = (item: WishItem) => this.set({ draft: { seen: item, before: fieldsOf(item), fields: fieldsOf(item) } });

  type = (fields: WishFields) => { if (this.kept.draft) this.set({ draft: { ...this.kept.draft, fields } }); };

  closeDraft = (save: boolean) => {
    const { draft } = this.kept;
    this.set({ draft: null });
    if (save && draft) this.change(draft.seen, changesOf(draft.before, draft.fields));
  };

  add = (name: string) => {
    const now = new Date().toISOString();
    this.push({ seen: { id: crypto.randomUUID(), name, price: 0, url: '', tags: [], rank: 3, memo: '', purchased: false, status: 'interested', createdAt: now, updatedAt: now }, add: true, changes: {} });
  };

  change = (seen: WishItem, changes: WishChanges) => { if (Object.keys(changes).length) this.push({ seen, changes }); };

  private push(edit: Omit<WishEdit, 'key' | 'state'>) {
    this.set({ edits: [...this.kept.edits, { ...edit, key: crypto.randomUUID(), state: 'waiting' }] });
    void this.send();
  }

  /** `latest` is the item as it is now, which the user has been shown since a conflict. */
  retry = (edit: WishEdit, latest?: WishItem) => {
    this.set({ edits: this.kept.edits.map(other => other.key === edit.key ? { ...other, seen: latest ?? other.seen, state: 'waiting' } : other) });
    void this.send();
  };

  /** Later changes to the same item were made on top of this one, so they go with it. */
  discard = (edit: WishEdit) => {
    this.set({ edits: this.kept.edits.filter(other => other.seen.id !== edit.seen.id) });
  };

  /** Opens what could not be saved in the form, on top of the item as it is now. */
  reopen = (edit: WishEdit, latest: WishItem) => {
    const changes = Object.assign({}, ...this.kept.edits.filter(other => other.seen.id === edit.seen.id).map(other => other.changes)) as WishChanges;
    this.discard(edit);
    this.set({ draft: { seen: latest, before: fieldsOf(latest), fields: fieldsOf({ ...latest, ...changes }) } });
    if (changes.status) this.change(latest, { status: changes.status }); // The form has no field for it.
  };

  send = async () => {
    if (this.sending) return;
    this.sending = true;
    try {
      for (let edit; !this.closed && (edit = sendable(this.kept.edits)[0]);) await this.sendOne(edit);
    } finally { this.sending = false; }
  };

  private async sendOne(edit: WishEdit) {
    // A phone cuts the connection of an app that was left. That is not a failure: it is sent again on return.
    let left = isHidden();
    const onLeave = () => { left ||= isHidden(); };
    document.addEventListener('visibilitychange', onLeave);
    let state: WishEdit['state'] = 'failed';
    try {
      const { id, name } = edit.seen;
      const response = await postApi(this.user, PATH, edit.add ? { add: { id, name } } : { seen: edit.seen, changes: edit.changes });
      if (this.closed) return;
      if (response.ok) {
        const list = await response.json() as { items: WishItem[] };
        if (this.closed) return;
        const saved = list.items.find(item => item.id === id);
        const onSaved = <T extends { seen: WishItem }>(other: T) => saved && other.seen.id === id ? { ...other, seen: saved } : other;
        putApi(this.user, PATH, list);
        save(this.user.uid, PATH, list);
        this.set({ edits: this.kept.edits.filter(other => other.key !== edit.key).map(onSaved), draft: this.kept.draft && onSaved(this.kept.draft) });
        return;
      }
      if (response.status === 409) {
        state = 'conflict';
        await refetchApi(this.user, PATH).catch(() => {});
      }
    } catch {
      if (left) { await shown(); return; } // It is still waiting, so the loop sends it again.
    } finally { document.removeEventListener('visibilitychange', onLeave); }
    this.set({ edits: this.kept.edits.map(other => other.key === edit.key ? { ...other, state } : other) });
  }
}

/** The changes that are not held back by an earlier one to the same item that could not be saved. */
export function sendable(edits: WishEdit[]) {
  const held = new Set<string>();
  return edits.filter(edit => {
    if (edit.state !== 'waiting') held.add(edit.seen.id);
    return !held.has(edit.seen.id);
  });
}

/** The list as it will be once the waiting changes are saved. */
export function withEdits(items: WishItem[], edits: WishEdit[]): WishItem[] {
  return sendable(edits).reduce((list, { add, seen, changes }) => {
    if (add) return list.some(item => item.id === seen.id) ? list : [...list, seen];
    return list.map(item => item.id !== seen.id ? item : { ...item, ...changes, ...(changes.status && { purchased: changes.status === 'bought' }) });
  }, items);
}

const stores = new WeakMap<User, Store>();
function storeOf(user: User) {
  let store = stores.get(user);
  if (!store) stores.set(user, store = new Store(user));
  return store;
}

/** Call this once the login is known: sends what was left at the last visit, and keeps only this user's. */
export function startWishEdits(user: User | null) {
  if (!user) { remove(); return; }
  const store = storeOf(user);
  store.closed = false;
  if (store.kept === EMPTY) remove();
  void store.send();
  return () => { store.closed = true; };
}

const noStore = () => () => {};

export function useWishEdits(user: User | null) {
  const store = user && storeOf(user);
  const kept = useSyncExternalStore(store?.subscribe ?? noStore, useCallback(() => store?.kept ?? EMPTY, [store]));
  return { ...kept, store };
}
