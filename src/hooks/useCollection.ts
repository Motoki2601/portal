import { useState, useEffect } from 'react';
import type { BaseItem, CollectionOperation } from '../collectionOperations';
import type { CollectionStorage } from '../collectionStorage';

const nextId = () => crypto.randomUUID();

export function useCollection<T extends BaseItem>(storage: CollectionStorage<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saveError, setSaveError] = useState(false);

  // Returning to the app or regaining the network picks up changes made elsewhere.
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const next = await storage.load();
        if (!active) return;
        setItems(next);
        setStatus('ready');
      } catch {
        // Keep an already shown list: saving always starts from the latest file.
        if (active) setStatus(previous => previous === 'ready' ? previous : 'error');
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [storage]);

  useEffect(() => {
    if (!saveError) return;
    const timer = setTimeout(() => setSaveError(false), 4000);
    return () => clearTimeout(timer);
  }, [saveError]);

  const persist = async (operation: CollectionOperation<T>): Promise<boolean> => {
    if (status !== 'ready') {
      setSaveError(true);
      return false;
    }
    try {
      setItems(await storage.save(operation));
      setSaveError(false);
      return true;
    } catch {
      setSaveError(true);
      return false;
    }
  };

  const upsert = (data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>, editItem: T | null) => {
    const now = new Date().toISOString();
    return persist(editItem
      ? { kind: 'edit', id: editItem.id, expectedUpdatedAt: editItem.updatedAt, data, updatedAt: now }
      : { kind: 'add', item: { ...data, id: nextId(), createdAt: now, updatedAt: now } as T });
  };
  const remove = (id: string) => {
    const item = items.find(i => i.id === id);
    if (item && confirm('削除しますか？')) {
      void persist({ kind: 'remove', id, expectedUpdatedAt: item.updatedAt });
    }
  };
  const update = (id: string, patch: Partial<Omit<T, 'id' | 'createdAt' | 'updatedAt'>>) => {
    void persist({ kind: 'update', id, patch, updatedAt: new Date().toISOString() });
  };

  return { items, upsert, remove, update, saveError, ready: status === 'ready', loadError: status === 'error' };
}
