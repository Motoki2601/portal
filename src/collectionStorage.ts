import { applyCollectionOperation, type BaseItem, type CollectionOperation } from './collectionOperations.ts';
import { GithubError, type GithubClient } from './github.ts';

const ATTEMPTS = 4;

// These files can also be edited outside Portal. Refuse unreadable content
// instead of treating it as an empty list and overwriting it.
function parse<T extends BaseItem>(text: string): T[] {
  const items = (JSON.parse(text) as { items?: unknown } | null)?.items;
  if (!Array.isArray(items) || !items.every(item => typeof item?.id === 'string')) throw new Error('Invalid collection file');
  return items.map(item => ({ ...item, tags: item.tags ?? [] }));
}

const format = (items: unknown[]) => `${JSON.stringify({ items }, null, 2)}\n`;

export function createCollectionStorage<T extends BaseItem>(
  client: Pick<GithubClient, 'read' | 'write'>,
  collection: 'wishlist' | 'recipes' | 'books',
  wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms)),
) {
  const path = `portal/${collection}.json`;
  let queue: Promise<unknown> = Promise.resolve();
  // One request at a time, so a slow load cannot replace the result of a later save.
  function enqueue<R>(task: () => Promise<R>): Promise<R> {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  return {
    load: (): Promise<T[]> => enqueue(async () => {
      const file = await client.read(path);
      return file ? parse<T>(file.text) : [];
    }),

    // Apply the operation to the latest file; start over when another writer wins first.
    save: (operation: CollectionOperation<T>): Promise<T[]> => enqueue(async () => {
      for (let attempt = 1; ; attempt++) {
        const file = await client.read(path);
        const items = applyCollectionOperation(file ? parse<T>(file.text) : [], operation);
        try {
          await client.write(path, format(items), `portal: ${collection} ${operation.kind}`, file?.sha);
          return items;
        } catch (error) {
          // 409: the file or branch moved. 422 without sha: the file was just created.
          const conflict = error instanceof GithubError && (error.status === 409 || (error.status === 422 && !file));
          if (!conflict || attempt === ATTEMPTS) throw error;
          await wait(300 * attempt);
        }
      }
    }),

    /** Creates the file from existing data. Returns false, changing nothing, if it already exists. */
    importOnce: (items: T[]): Promise<boolean> => enqueue(async () => {
      if (await client.read(path)) return false;
      const text = format(items);
      parse(text);
      await client.write(path, text, `portal: ${collection} import from Firebase`);
      return true;
    }),
  };
}

export type CollectionStorage<T extends BaseItem> = ReturnType<typeof createCollectionStorage<T>>;
