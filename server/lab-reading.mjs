import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const hostKey = 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n';
const LAB = 'git@github.com:Motoki2601/lab.git';
const LIFE = 'git@github.com:Motoki2601/Personal-OS-Life.git';
const RECORDS = 'alcohols/records';
const READERS = 4;
const REUSE_MS = 5 * 60000;

const FIELDS = {
  'ひとこと説明': 'summary', 'ラベル表記': 'label', '種類': 'type', '産地': 'origin', '原料': 'ingredient', '度数': 'abv', '味': 'taste',
  '感想': 'impression', 'また飲みたい': 'again', '日付': 'date', 'お店': 'shop', '値段': 'price', '状態': 'status',
};

// Fields come before the first "## " heading, so a term explained below can share a field's name.
export function parseRecord(id, text) {
  const lines = text.split(/\r?\n/);
  const name = lines[0].startsWith('# ') ? lines[0].slice(2).trim() : '';
  if (!name) throw Error(`Unusable record ${id}`);
  const record = { id, number: Number(id.slice(5)), name, ...Object.fromEntries(Object.values(FIELDS).map(key => [key, ''])), words: [], notes: [], sources: [] };
  let section = '';
  for (const line of lines) {
    if (line.startsWith('## ')) { section = line.slice(3).trim(); continue; }
    const found = /^- ([^：]+)：(.*)$/.exec(line);
    if (!section) {
      if (found && Object.hasOwn(FIELDS, found[1])) record[FIELDS[found[1]]] = found[2].trim();
    } else if (section === '言葉の意味') {
      if (found) record.words.push({ term: found[1].trim(), meaning: found[2].trim() });
    } else if (section === 'ネットの情報') {
      // The page links to these, so nothing but https may pass.
      if (found?.[1] === '参考') {
        for (const [, title, url] of found[2].matchAll(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g)) {
          if (URL.canParse(url)) record.sources.push({ title, url });
        }
      } else if (line.startsWith('- ')) record.notes.push(line.slice(2).trim());
    }
  }
  return record;
}

// The repositories, branch and folder are fixed here; request input never reaches git.
async function cloneRecords(repository, privateKey, run) {
  const directory = await mkdtemp(join(tmpdir(), 'lab-reading-'));
  try {
    const key = join(directory, 'key');
    const hosts = join(directory, 'known_hosts');
    await writeFile(key, privateKey, { mode: 0o600 });
    await writeFile(hosts, hostKey, { mode: 0o600 });
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: `ssh -i ${key} -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${hosts} -o BatchMode=yes` };
    const repo = join(directory, 'repo');
    await run('git', ['clone', '--quiet', '--depth=1', '--no-checkout', '--branch', 'main', repository, repo], { env, timeout: 30000, maxBuffer: 1024 * 1024 });
    const git = async (args, encoding = 'utf8') => (await run('git', ['-C', repo, ...args], { env, timeout: 10000, maxBuffer: 4 * 1024 * 1024, encoding })).stdout;
    const paths = (await git(['ls-tree', '-r', '--name-only', 'HEAD', '--', RECORDS])).split('\n');
    const known = new Set(paths);
    const ids = paths.map(path => /^alcohols\/records\/(\d{4}-\d{3,})\.md$/.exec(path)?.[1]).filter(Boolean);
    const photos = new Map();
    const items = [];
    // A few at a time, so that the number of git processes does not grow with the records.
    const read = async () => {
      for (let id = ids.shift(); id; id = ids.shift()) {
        const record = parseRecord(id, await git(['show', `HEAD:${RECORDS}/${id}.md`]));
        const photo = `${RECORDS}/photos/${id}.jpg`;
        // A photo that cannot be read, such as one over the size limit, must not hide the list.
        // It stays marked as present, so that its page says that it could not be shown.
        if (known.has(photo)) await git(['show', `HEAD:${photo}`], 'buffer').then(image => photos.set(id, image), () => {});
        items.push({ ...record, hasPhoto: known.has(photo) });
      }
    };
    await Promise.all(Array.from({ length: READERS }, read));
    return { items: items.sort((a, b) => a.number - b.number), photos };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

// Records and photos stay in this instance's memory for five minutes. A failed clone is not kept.
// Callers must authorize every request before they get here.
function createReader(repository, privateKey, run = exec, now = () => new Date()) {
  if (!privateKey) return null;
  let saved = null;
  let pending = null;
  function load() {
    const startedAt = now().getTime();
    const age = saved && startedAt - saved.startedAt;
    if (saved && age >= 0 && age < REUSE_MS) return Promise.resolve(saved);
    pending ??= cloneRecords(repository, privateKey, run)
      .then(records => (saved = { ...records, startedAt }))
      .finally(() => { pending = null; });
    return pending;
  }
  return {
    async list() { return { items: (await load()).items }; },
    async photo(id) { return (await load()).photos.get(id) ?? null; },
  };
}

// The records are moving from lab to life (specs/005-alcohol-from-life). Both are read until the page has switched.
export const createLabReader = (...options) => createReader(LAB, ...options);
export const createLifeAlcoholReader = (...options) => createReader(LIFE, ...options);
