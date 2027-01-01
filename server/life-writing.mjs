import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual, promisify } from 'node:util';
import { AppError, invalid } from './application.mjs';
import { LIFE_REPOSITORY, WISHLIST, Unusable, parseWishlist, reasoned, withLifeKey } from './life-reading.mjs';

const exec = promisify(execFile);
const ATTEMPTS = 3;
const EDITABLE = ['name', 'price', 'url', 'rank', 'tags', 'memo', 'why', 'next', 'status'];

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasOnly = (value, names) => isObject(value) && Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
const isNewId = value => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);

function checkRequest(body) {
  if (hasOnly(body, ['add'])) {
    if (!hasOnly(body.add, ['id', 'name']) || !isNewId(body.add.id)) throw invalid('Invalid item');
  } else if (hasOnly(body, ['seen', 'changes'])) {
    const names = isObject(body.changes) ? Object.keys(body.changes) : [];
    if (!isObject(body.seen) || typeof body.seen.id !== 'string' || !names.length || names.some(name => !EDITABLE.includes(name))) throw invalid('Invalid change');
  } else throw invalid('Invalid request');
}

function edited(item, changes) {
  const next = { ...item, ...changes };
  for (const name of ['why', 'next']) if (next[name] === '') delete next[name]; // Life leaves unused fields out.
  if (Object.hasOwn(changes, 'status')) next.purchased = changes.status === 'bought';
  return next;
}

// The list after the request, or null when it already holds what was asked for. That happens when
// an answer was lost and the same request comes again, so it is a success and not a conflict.
export function applyWish(items, body, time) {
  if (body.add) {
    const { id, name } = body.add;
    if (items.some(item => item.id === id)) return null;
    return [...items, { id, name, price: 0, url: '', tags: [], rank: 3, memo: '', purchased: false, status: 'interested', createdAt: time, updatedAt: time }];
  }
  const index = items.findIndex(item => item.id === body.seen.id);
  const next = index < 0 ? null : edited(items[index], body.changes);
  if (next && isDeepStrictEqual(next, items[index])) return null;
  // The whole item is compared, because an edit by hand can leave updatedAt as it was.
  if (!next || !isDeepStrictEqual(items[index], body.seen)) throw new AppError('CONFLICT', 'The item has changed', 409);
  return items.with(index, { ...next, updatedAt: time });
}

/** Saves one change at a time to the wishlist on Life's main branch. No other file can change. */
export function createLifeWishWriter(privateKey, source, { run = exec, repository = LIFE_REPOSITORY, now = () => new Date() } = {}) {
  if (!privateKey || !source) return null;

  const attempt = body => withLifeKey(privateKey, async (directory, keyEnv) => {
    const author = { NAME: 'Portal', EMAIL: 'portal@users.noreply.github.com' };
    const env = {
      ...keyEnv, LC_ALL: 'C',
      ...Object.fromEntries(Object.entries(author).flatMap(([name, value]) => [[`GIT_AUTHOR_${name}`, value], [`GIT_COMMITTER_${name}`, value]])),
    };
    // Request input never reaches git's arguments, and git's own messages never reach the log.
    const git = async (step, ...args) => {
      try { return (await run('git', args, { env, timeout: 30000, maxBuffer: 1024 * 1024, encoding: 'utf8' })).stdout; }
      catch (error) { throw reasoned(`life: saving the wishlist: ${step} failed`, error); }
    };
    const clone = join(directory, 'repo');
    const here = (step, ...args) => git(step, '-C', clone, ...args);
    await git('clone', 'clone', '--quiet', '--depth=1', '--no-checkout', '--branch', 'main', repository, clone);
    const text = await here('read', 'show', `HEAD:${WISHLIST}`);
    let items;
    try { ({ items } = parseWishlist(text)); } catch (error) {
      throw reasoned(`life: ${WISHLIST}: ${error instanceof Unusable ? error.message : 'unexpected content'}`, error);
    }
    let next;
    try { next = applyWish(items, body, now().toISOString()); } catch (error) {
      source.replace(WISHLIST, text); // After a conflict the page asks for the list again and must not get an old one.
      throw error;
    }
    if (!next) return text;
    const nextText = `${JSON.stringify(next, null, 2)}\n`;
    try { parseWishlist(nextText); } catch { throw invalid('The item is not in the right format'); }

    const file = join(directory, 'wishlist.json');
    await writeFile(file, nextText);
    const blob = (await here('commit', 'hash-object', '-w', '--no-filters', file)).trim();
    await here('commit', 'read-tree', 'HEAD');
    await here('commit', 'update-index', '--cacheinfo', `100644,${blob},${WISHLIST}`);
    const tree = (await here('commit', 'write-tree')).trim();
    const commit = (await here('commit', 'commit-tree', tree, '-p', 'HEAD', '-m', 'chore: update wishlist from portal')).trim();
    await here('push', 'push', '--quiet', 'origin', `${commit}:refs/heads/main`);
    return nextText;
  });

  async function save(body) {
    for (let count = 1; ; count++) {
      try {
        const text = await attempt(body);
        source.replace(WISHLIST, text);
        return parseWishlist(text);
      } catch (error) {
        // Something else reached main first. Start again from it; never force.
        if (count === ATTEMPTS || !/\[(remote )?rejected\]/.test(error.cause?.stderr ?? '')) throw error;
      }
    }
  }

  let last = Promise.resolve();
  return async body => {
    checkRequest(body);
    const result = last.then(() => save(body));
    last = result.catch(() => {});
    return result;
  };
}
