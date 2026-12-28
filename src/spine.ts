const accent = (percent: number, base: string) => `color-mix(in oklab, var(--color-accent) ${percent}%, ${base})`;
const cloths = [
  { background: 'var(--color-accent)', color: '#ffffff' },
  { background: '#e6e6e6', color: '#1a1a1a' },
  { background: accent(45, 'white'), color: '#1a1a1a' },
  { background: accent(65, 'black'), color: '#ffffff' },
  { background: '#f2f2f2', color: '#1a1a1a' },
  { background: accent(20, 'white'), color: '#1a1a1a' },
  { background: '#4d4d4d', color: '#ffffff' },
  { background: '#cccccc', color: '#1a1a1a' },
];

/** 書影がないので、書名から決まる濃淡と幅で、寝かせて積んだ本の背表紙を作る。同じ本はいつも同じ見た目になる。 */
export function spine(title: string) {
  let hash = 7;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return { ...cloths[hash % cloths.length], width: `${88 + (hash >>> 4) % 13}%` };
}
