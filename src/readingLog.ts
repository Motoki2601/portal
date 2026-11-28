const knownStatuses = ['読み終わった', '読みたい'] as const;
type ReadingStatus = typeof knownStatuses[number];

export interface ReadingBook {
  title: string;
  credits: string;
  names: string[];
  status: ReadingStatus;
  note: string;
  url?: string;
}

const header = ['書名', '著者等', '状態', 'メモ'];
const separator = /^:?-{3,}:?$/;

function cells(line: string): string[] {
  return line.trim().slice(1, -1).split(/(?<!\\)\|/)
    .map(cell => cell.trim().replaceAll('\\|', '|'));
}

function parseTitle(value: string): { title: string; url?: string } {
  const link = value.match(/^\[(.+)\]\((https:\/\/[^\s]+)\)$/);
  return link ? { title: link[1], url: new URL(link[2]).href } : { title: value };
}

export function parseReadingLog(markdown: string): ReadingBook[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex(line =>
    /^\s*\|.*\|\s*$/.test(line) && cells(line).join('|') === header.join('|'),
  );
  const divider = start < 0 ? [] : cells(lines[start + 1] ?? '');
  if (divider.length !== header.length || !divider.every(cell => separator.test(cell))) {
    throw new Error('読書記録の表が見つかりません。Gitの reading_log.md を確認してください。');
  }

  const books: ReadingBook[] = [];
  for (let index = start + 2; index < lines.length; index++) {
    if (!lines[index].trim().startsWith('|')) break;

    const values = cells(lines[index]);
    const [book, credits, state, note] = values;
    const status = knownStatuses.find(value => value === state);
    if (!lines[index].trimEnd().endsWith('|') || values.length !== header.length || !book || !status) {
      throw new Error(`読書記録の ${index + 1} 行目で、書名か読書状態を確認してください。`);
    }
    const names = [...new Set(credits.split('、').map(name => name.replace(/（[^（）]*）$/, '').trim()).filter(Boolean))];
    books.push({ ...parseTitle(book), credits, names, status, note });
  }
  return books;
}
