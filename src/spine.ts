const cloths = ['#1f4b3d', '#dfeee8', '#8fb8a6', '#ecb23c', '#f7f8fb', '#a93650', '#5d9079', '#27357e'];
const light = new Set(['#dfeee8', '#8fb8a6', '#ecb23c', '#f7f8fb']);

/** 書影がないので、書名から決まる色と高さで背表紙を作る。同じ本はいつも同じ見た目になる。 */
export function spine(title: string) {
  let hash = 7;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  const background = cloths[hash % cloths.length];
  return { background, color: light.has(background) ? '#17213d' : '#ffffff', height: `${78 + (hash >>> 4) % 23}%` };
}
