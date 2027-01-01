import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { NEWS, newsPath, recentDates } from './news.mjs';

const exec = promisify(execFile);
const hostKey = 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n';

const READING = 'notes/reading_log.md';
const SUPPLIES = ['inventory/derived/estimates.json', 'inventory/master/items.json', 'inventory/state/sync_state.json'];
const UPDATES = 'docs/updates.json';
export const WISHLIST = 'lists/wishlist.json';
const RECIPES = 'lists/recipes.json';
const INSIGHTS = 'docs/insights.html';
const EXPENSES = 'finance/weekly.json';
const EXPLAINERS = 'explainers/index.json';
const PATHS = [READING, ...SUPPLIES, UPDATES, WISHLIST, RECIPES, INSIGHTS, EXPENSES, EXPLAINERS];
const READERS = 8;

const isExplainerId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
const explainerPath = id => `explainers/${id}.html`;

// The pages that the index names. An unusable index names none here and fails when it is read.
function explainerPaths(text) {
  try { return [...new Set(JSON.parse(text).map(entry => entry?.id).filter(isExplainerId))].map(explainerPath); } catch { return []; }
}

export const LIFE_REPOSITORY = 'git@github.com:Motoki2601/Personal-OS-Life.git';

// Gives `work` an empty folder and the environment with which git uses the key, then removes both.
export async function withLifeKey(privateKey, work) {
  const directory = await mkdtemp(join(tmpdir(), 'life-reading-'));
  try {
    const key = join(directory, 'key');
    const hosts = join(directory, 'known_hosts');
    await writeFile(key, privateKey, { mode: 0o600 });
    await writeFile(hosts, hostKey, { mode: 0o600 });
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: `ssh -i ${key} -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${hosts} -o BatchMode=yes` };
    return await work(directory, env);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

// The repository, branch and files are fixed here; request input never reaches git.
// Resolves to path -> { text } or { error }, so one missing file does not fail the others.
function cloneFiles(privateKey, run, time) {
  return withLifeKey(privateKey, async (directory, env) => {
    await run('git', ['clone', '--quiet', '--depth=1', '--no-checkout', '--branch', 'main', LIFE_REPOSITORY, join(directory, 'repo')], { env, timeout: 30000, maxBuffer: 1024 * 1024 });
    const show = async path => {
      try {
        const { stdout } = await run('git', ['-C', join(directory, 'repo'), 'show', `HEAD:${path}`], { env, timeout: 10000, maxBuffer: 1024 * 1024, encoding: 'utf8' });
        return [path, { text: stdout }];
      } catch (error) { return [path, { error }]; }
    };
    const files = new Map(await Promise.all(PATHS.map(show)));
    const showAll = async paths => {
      for (let i = 0; i < paths.length; i += READERS) {
        for (const [path, file] of await Promise.all(paths.slice(i, i + READERS).map(show))) files.set(path, file);
      }
    };
    await showAll(explainerPaths(files.get(EXPLAINERS).text));
    // News has one file per day, so its folder is listed and only the days that can be shown are read.
    try {
      const { stdout } = await run('git', ['-C', join(directory, 'repo'), 'ls-tree', '--name-only', 'HEAD', `${NEWS}/`], { env, timeout: 10000, maxBuffer: 1024 * 1024, encoding: 'utf8' });
      const paths = recentDates(stdout.split('\n'), time).map(newsPath);
      await showAll(paths);
      files.set(NEWS, { text: paths });
    } catch (error) { files.set(NEWS, { error }); }
    return files;
  });
}

// The message reaches the log, so it may name a file, an entry number and a known field, never what
// a file contains. JSON.parse and git quote the content in theirs, so those are replaced.
export class Unusable extends Error {}
export const reasoned = (reason, cause) => Object.assign(Error(reason, { cause }), { logReason: reason });

function parseJson(text, name = 'the file') {
  try { return JSON.parse(text); } catch { throw new Unusable(`${name} is not valid JSON`); }
}

const REUSE_MS = 5 * 60000;

// One clone serves every kind of record. The last files stay in this instance's memory, and
// requests that arrive during a clone wait for it. A failed clone is not kept, and expired files
// are never used. Callers must authorize every request before they get here.
export function createLifeSource(privateKey, run = exec, now = () => new Date()) {
  if (!privateKey) return null;
  let saved = null;
  let pending = null;
  let warming = null;
  const written = new Map(); // path -> { text, at }: what the portal itself saved last.
  function load() {
    const startedAt = now().getTime();
    const age = saved && startedAt - saved.startedAt;
    if (saved && age >= 0 && age < REUSE_MS) return Promise.resolve(saved);
    pending ??= cloneFiles(privateKey, run, startedAt)
      .then(files => {
        // This clone may have begun before the portal's own change was pushed.
        for (const [path, { text, at }] of written) if (at >= startedAt) files.set(path, { text });
        return (saved = { files, startedAt });
      })
      .finally(() => { pending = null; });
    return pending;
  }
  return {
    now,
    // Clones when the server starts, before the first request has been authorized. Cloud Run can
    // pause this between requests until it fails, so a request then clones by itself.
    warm() { warming ??= load().then(() => {}, () => {}); },
    // Call this after a push, so that the next request shows the change without a new clone.
    replace(path, text) {
      written.set(path, { text, at: now().getTime() });
      saved?.files.set(path, { text });
    },
    // A file that is missing or that `parse` rejects drops the saved files, so a corrected
    // file is read at the next request instead of after five minutes.
    async read(paths, parse) {
      await warming;
      const current = await load().catch(error => { throw reasoned('life: clone failed', error); });
      try {
        return parse(...paths.map(path => {
          const { text, error } = current.files.get(path) ?? { error: true };
          if (error) throw new Unusable(`${path} is missing or could not be read`);
          return text;
        }));
      } catch (error) {
        if (saved === current) saved = null;
        throw reasoned(`life: ${paths.join(', ')}: ${error instanceof Unusable ? error.message : 'unexpected content'}`, error);
      }
    },
  };
}

export function createLifeReadingReader(source) {
  return source && (() => source.read([READING], text => text));
}

const isText = value => typeof value === 'string';
const isName = value => isText(value) && value.trim() !== '';

const DAY = 86400000;
const WITHIN_DAYS = 14;

// Only names and predicted dates leave the server. Items that are snoozed, awaiting
// delivery or predicted with low confidence are left out, as in life's RUNBOOK.
export function dueSupplies(estimates, items, syncState, today) {
  const names = new Map(items.map(item => [item.item_id, item.name]));
  const held = new Set((syncState.pending ?? []).map(entry => entry.item_id));
  return {
    estimatedOn: estimates.as_of,
    items: estimates.items.flatMap(estimate => {
      const { item_id: id, estimated_reorder_date: date, confidence } = estimate;
      if (!estimate.tracking_enabled || !date || !['medium', 'high'].includes(confidence) || held.has(id) || !names.has(id)) return [];
      if (estimate.snooze_until && today < estimate.snooze_until) return [];
      const daysLeft = Math.round((Date.parse(date) - Date.parse(today)) / DAY);
      return daysLeft > WITHIN_DAYS ? [] : [{ name: names.get(id), date, daysLeft, confidence }];
    }).sort((a, b) => a.daysLeft - b.daysLeft),
  };
}

// Only the files are reused: days left and snoozing follow the date in Japan at each request.
export function createLifeSuppliesReader(source) {
  return source && (() => source.read(SUPPLIES, (...texts) => {
    const today = new Date(source.now().getTime() + 9 * 3600000).toISOString().slice(0, 10);
    return dueSupplies(...texts.map((text, index) => parseJson(text, SUPPLIES[index])), today);
  }));
}

const UPDATE_FIELDS = ['date', 'area', 'title', 'summary', 'usage'];

function parseSources(sources, number) {
  if (!Array.isArray(sources)) throw new Unusable(`entry ${number}: sources`);
  return sources.map(source => {
    const { title, url } = source ?? {};
    // The page links to these, so nothing but https may pass.
    if (typeof title !== 'string' || !title.trim() || typeof url !== 'string' || !URL.canParse(url) || new URL(url).protocol !== 'https:') throw new Unusable(`entry ${number}: sources`);
    return { title, url };
  });
}

// Only the known fields leave the server. One unusable entry fails the whole read, so a
// mistake in life is noticed instead of silently hiding an update.
export function parseUpdates(text) {
  const entries = parseJson(text);
  if (!Array.isArray(entries)) throw new Unusable('must be an array');
  const items = entries.map((entry, index) => {
    const fields = entry?.note === undefined ? UPDATE_FIELDS : [...UPDATE_FIELDS, 'note'];
    const wrong = fields.find(field => typeof entry?.[field] !== 'string' || !entry[field].trim() || (field === 'date' && !/^\d{4}-\d\d-\d\d$/.test(entry.date)));
    if (wrong) throw new Unusable(`entry ${index + 1}: ${wrong}`);
    return { ...Object.fromEntries(fields.map(field => [field, entry[field]])), sources: parseSources(entry.sources ?? [], index + 1) };
  });
  return { items: items.sort((a, b) => b.date.localeCompare(a.date)) }; // Stable: the file's order within a day.
}

export function createLifeUpdatesReader(source) {
  return source && (() => source.read([UPDATES], parseUpdates));
}

const isTime = value => isText(value) && /^\d{4}-\d\d-\d\dT.+(Z|[+-]\d\d:\d\d)$/.test(value) && !Number.isNaN(Date.parse(value));
// The page links to these, so nothing but the web may pass.
const isLink = value => value === '' || (isText(value) && /^https?:\/\//.test(value) && URL.canParse(value));
const isFlag = value => typeof value === 'boolean';
const LIST_FIELDS = {
  id: isName, name: isName, url: isLink, tags: value => Array.isArray(value) && value.every(isName),
  rank: value => Number.isInteger(value) && value >= 1 && value <= 5, memo: isText, createdAt: isTime, updatedAt: isTime,
};
const isPrice = value => Number.isFinite(value) && value >= 0;
const isDate = value => isText(value) && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const CANDIDATE_FIELDS = { name: isName, url: isLink, price: isPrice, checkedOn: isDate };
const isCandidate = entry => Object.keys(entry ?? {}).length === Object.keys(CANDIDATE_FIELDS).length &&
  Object.entries(CANDIDATE_FIELDS).every(([name, valid]) => valid(entry[name]));
const STATUSES = ['interested', 'comparing', 'decided', 'bought', 'dropped'];
const WISH_FIELDS = { ...LIST_FIELDS, price: isPrice, purchased: isFlag };
// Items written before these fields existed have none of them.
const WISH_OPTIONAL = {
  status: (value, entry) => STATUSES.includes(value) && entry.purchased === (value === 'bought'),
  why: isText, next: isText, candidates: value => Array.isArray(value) && value.every(isCandidate),
};
const RECIPE_FIELDS = { ...LIST_FIELDS, ingredients: isText, cooked: isFlag };

// The same rules as check_records.py in life. Every field but the optional ones is required and one unusable entry fails
// the whole read, so a mistake made while editing is noticed instead of hiding or changing an item.
function parseList(text, fields, optional = {}) {
  const entries = parseJson(text);
  if (!Array.isArray(entries)) throw new Unusable('must be an array');
  const names = Object.keys(fields);
  entries.forEach((entry, index) => {
    const wrong = names.find(name => !fields[name](entry?.[name])) ??
      Object.keys(entry).find(name => !names.includes(name) && !(Object.hasOwn(optional, name) && optional[name](entry[name], entry)));
    if (wrong !== undefined) throw new Unusable(`entry ${index + 1}: ${names.includes(wrong) || Object.hasOwn(optional, wrong) ? wrong : 'a field that is not known'}`);
  });
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Unusable('the same id is used twice');
  return { items: entries };
}

export const parseWishlist = text => parseList(text, WISH_FIELDS, WISH_OPTIONAL);

export function createLifeWishlistReader(source) {
  return source && (() => source.read([WISHLIST], parseWishlist));
}

export function createLifeRecipesReader(source) {
  return source && (() => source.read([RECIPES], text => parseList(text, RECIPE_FIELDS)));
}

// life builds this page from its own data. It is passed on whole and shown with scripts disabled.
export function parseInsights(text) {
  if (!text.startsWith('<!doctype html>')) throw new Unusable('not an HTML page');
  return { html: text };
}

export function createLifeInsightsReader(source) {
  return source && (() => source.read([INSIGHTS], parseInsights));
}

const EXPLAINER_FIELDS = { id: isExplainerId, title: isName, date: isDate };

// One unusable entry fails the whole list, so a mistake in life is noticed instead of hiding a page.
export function parseExplainers(text) {
  const entries = parseJson(text);
  if (!Array.isArray(entries)) throw new Unusable('must be an array');
  const names = Object.keys(EXPLAINER_FIELDS);
  entries.forEach((entry, index) => {
    const wrong = names.find(name => !EXPLAINER_FIELDS[name](entry?.[name]));
    if (wrong) throw new Unusable(`entry ${index + 1}: ${wrong}`);
    if (Object.keys(entry).length !== names.length) throw new Unusable(`entry ${index + 1}: a field that is not known`);
  });
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Unusable('the same id is used twice');
  return { items: entries.sort((a, b) => b.date.localeCompare(a.date)) }; // Stable: the file's order within a day.
}

export function createLifeExplainersReader(source) {
  return source && {
    list: () => source.read([EXPLAINERS], parseExplainers),
    // null when the index does not name the page, so request input only selects a listed file.
    async page(id) {
      const { items } = await source.read([EXPLAINERS], parseExplainers);
      if (!items.some(item => item.id === id)) return null;
      return source.read([explainerPath(id)], text => {
        if (!/^<!doctype html>/i.test(text)) throw new Unusable('not an HTML page');
        return { html: text };
      });
    },
  };
}

const yen = n => Number.isSafeInteger(n) && n >= 0;
const sentence = s => typeof s === 'string' && s.trim() && s.length <= 200;

// Every amount must add up, so a category that was left out is noticed.
const expenseCategories = (categories, total) => categories && typeof categories === 'object' && !Array.isArray(categories) &&
  Object.entries(categories).every(([name, value]) => name.trim() && name.length <= 30 && yen(value)) &&
  Object.values(categories).reduce((sum, value) => sum + value, 0) === total;

// A month runs from its first day to its last; `through` is the last day the sums cover.
// `categories` splits the expense and is missing from months saved before it was added.
function expenseMonth(value) {
  if (!value || typeof value !== 'object') return false;
  const { month, through, income, expense, categories } = value;
  const split = Object.hasOwn(value, 'categories');
  if (Object.keys(value).length !== (split ? 5 : 4) || (split && !expenseCategories(categories, expense))) return false;
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month) || typeof through !== 'string' || !through.startsWith(`${month}-`)) return false;
  const date = new Date(through);
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === through && yen(income) && yen(expense);
}

export function createExpenseReader(source) {
  return source && (() => source.read([EXPENSES], text => {
    const { weeks, months = [] } = parseJson(text);
    const seen = new Set();
    if (!Array.isArray(weeks)) throw new Unusable('weeks must be an array');
    for (const [index, week] of weeks.entries()) {
      const { start, end, total, previous, categories, insights, action } = week;
      const date = new Date(start);
      if (Object.keys(week).length !== 7 || seen.has(start) || date.getUTCDay() !== 0 ||
          date.toISOString().slice(0, 10) !== start || new Date(+date + 6 * 86400000).toISOString().slice(0, 10) !== end ||
          !yen(total) || !yen(previous) || !expenseCategories(categories, total) ||
          !Array.isArray(insights) || insights.length !== 3 || !insights.every(sentence) || !sentence(action)) {
        throw new Unusable(`week ${index + 1}`);
      }
      seen.add(start);
    }
    // Income is optional: a file without `months` still serves its weeks.
    if (!Array.isArray(months)) throw new Unusable('months must be an array');
    for (const [index, value] of months.entries()) {
      if (!expenseMonth(value) || seen.has(value.month)) throw new Unusable(`month ${index + 1}`);
      seen.add(value.month);
    }
    return {
      weeks: weeks.sort((a, b) => b.start.localeCompare(a.start)),
      months: months.sort((a, b) => b.month.localeCompare(a.month)),
    };
  }));
}
