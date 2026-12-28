const cloths = ['#22365a', '#e6e6e6', '#8592a8', '#4d4d4d', '#f2f2f2', '#cdd4df', '#5a6b88', '#b3b3b3'];
const dark = new Set(['#22365a', '#4d4d4d', '#5a6b88']);

/** 書影がないので、書名から決まる濃淡と高さで背表紙を作る。同じ本はいつも同じ見た目になる。 */
export function spine(title: string) {
  let hash = 7;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  const background = cloths[hash % cloths.length];
  return { background, color: dark.has(background) ? '#ffffff' : '#1a1a1a', height: `${78 + (hash >>> 4) % 23}%` };
}
