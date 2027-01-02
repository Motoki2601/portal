// Opens every screen of the real app at phone widths with fictional data, checks it and takes pictures.
// Only Firebase and the API are replaced. Requests to anywhere else are refused and count as a problem.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { ANSWERS, NOW } from './data.mjs';

const WIDTHS = [375, 320];
const HEIGHT = 740;
const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('out', import.meta.url));

const stubs = {
  'firebase/app': 'export const initializeApp = () => ({});',
  'firebase/auth': `
    const user = { uid: 'fictional', getIdToken: async () => 'fictional' };
    export const getAuth = () => ({ currentUser: user });
    export class GoogleAuthProvider {}
    export const onAuthStateChanged = (auth, next) => { queueMicrotask(() => next(user)); return () => {}; };
    export const signInWithPopup = async () => {};
    export const signOut = async () => {};`,
};
const fakeLogin = {
  name: 'fake-login', enforce: 'pre',
  resolveId: id => id in stubs ? `\0stub:${id}` : null,
  load: id => id.startsWith('\0stub:') ? stubs[id.slice(6)] : null,
};

const problems = new Set();
const pictures = [];

/** Opens the app. `api.down` makes every answer a failure from then on. */
async function open(browser, url, width, api) {
  const context = await browser.newContext({ viewport: { width, height: HEIGHT }, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(new Date(NOW));
  page.on('pageerror', error => problems.add(`${width}px：画面のエラー ${error.message}`));
  page.on('console', message => {
    // The fixed clock is a script, which the frames of the reports refuse as they should.
    const expected = /^(Connecting to|Refused to connect to|Fetch API cannot load) .*https:\/\/example\.com\//.test(message.text()) || message.text().startsWith("Blocked script execution in 'about:srcdoc'") || ((api.down || api.refuseSaves) && message.text().startsWith('Failed to load resource'));
    if (message.type() === 'error' && !expected) problems.add(`${width}px：コンソールのエラー ${message.text()}`);
  });
  await context.route(target => target.origin !== new URL(url).origin && target.protocol.startsWith('http'), route => {
    const target = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const answer = target.hostname.endsWith('.run.app') ? ANSWERS[target.pathname] : undefined;
    if (answer === undefined) {
      problems.add(`架空のデータがない通信：${target.origin}${target.pathname}（APIなら screens/data.mjs に足す）`);
      return route.abort();
    }
    if (api.down || (api.refuseSaves && route.request().method() === 'POST')) return route.fulfill({ status: 500, headers, body: '' });
    if (api.holdSaves && route.request().method() === 'POST') return; // Never answered.
    return Buffer.isBuffer(answer) ? route.fulfill({ headers, contentType: 'image/png', body: answer }) : route.fulfill({ headers, json: answer });
  });
  await page.goto(url);
  return { page, close: () => context.close() };
}

/** Goes through the menus and tabs that are on the screen, so that a new one is never left out. */
async function visitAll(page, visit) {
  const menus = page.getByRole('navigation', { name: 'メニュー' }).getByRole('button');
  await menus.first().waitFor();
  for (const menu of await menus.all()) {
    await menu.click();
    const name = await menu.innerText();
    const tabs = await page.getByRole('group', { name, exact: true }).getByRole('button').all();
    if (!tabs.length) await visit(name);
    for (const tab of tabs) {
      await tab.click();
      await visit(`${name}・${await tab.innerText()}`);
    }
  }
}

const settle = page => page.waitForFunction(() => !document.querySelector('main [role="status"]'));

async function check(page, width, name) {
  const wide = await page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= limit) return null;
    // Unbroken text sticks out of its element, so the text itself is measured.
    const scrolls = element => element && element !== document.body && (/auto|scroll|hidden/.test(getComputedStyle(element).overflowX) || scrolls(element.parentElement));
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (texts.nextNode()) {
      range.selectNodeContents(texts.currentNode);
      if (range.getBoundingClientRect().right > limit + 1 && !scrolls(texts.currentNode.parentElement)) return texts.currentNode.data.trim().slice(0, 40);
    }
    return '文字以外';
  });
  if (wide !== null) problems.add(`${width}px「${name}」：横にはみ出している（「${wide}」のあたり）`);
  const bare = await page.locator('main :is(table, details, dl)').evaluateAll(all => all.find(one => !one.closest('.panel'))?.textContent.trim().slice(0, 40));
  if (bare !== undefined) problems.add(`${width}px「${name}」：白いカードに入っていない（「${bare}」のあたり）`);
  await page.evaluate(async () => { window.scrollTo(0, 0); await document.fonts.ready; });
  // As tall as its content, or the menu at the bottom would cover the middle of the picture.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width, height });
  pictures.push({ width, name, image: await page.screenshot({ animations: 'disabled' }) });
  await page.setViewportSize({ width, height: HEIGHT });
}

async function look(browser, url, width) {
  const api = { down: false, refuseSaves: false, holdSaves: false };
  const { page, close } = await open(browser, url, width, api);
  await visitAll(page, async name => {
    await settle(page);
    for (const alert of await page.locator('main [role="alert"]').allInnerTexts()) problems.add(`${width}px「${name}」：架空のデータを表示できない（${alert}）`);
    await check(page, width, name);
    if (await page.locator('main details:not([open])').count()) {
      await page.locator('main details').evaluateAll(all => all.forEach(one => { one.open = true; }));
      await check(page, width, `${name}（すべて開く）`);
    }
    if (name.endsWith('欲しいもの')) {
      await page.getByRole('button', { name: /を編集$/ }).first().click();
      const form = page.getByRole('dialog');
      await form.getByLabel('名前').fill('');
      await form.getByLabel('商品ページのURL').fill('example');
      await form.getByRole('button', { name: '閉じる' }).click();
      await form.getByRole('alert').first().waitFor();
      if (await form.evaluate(element => element.scrollWidth > element.clientWidth)) problems.add(`${width}px「${name}」：編集の画面が横にはみ出している`);
      // The form scrolls inside itself, so the window is made as tall as its content.
      await page.setViewportSize({ width, height: await form.evaluate(element => element.scrollHeight) });
      pictures.push({ width, name: `${name}（編集）`, image: await page.screenshot({ animations: 'disabled' }) });
      await page.setViewportSize({ width, height: HEIGHT });
      await form.getByRole('button', { name: '変更をやめる' }).click();
      await form.waitFor({ state: 'detached' });

      // The answer to the save is the same list, so the item comes back: only the message is looked at.
      const bar = async (label, text) => {
        await page.getByText(text).waitFor();
        pictures.push({ width, name: `${name}（${label}）`, image: await page.screenshot({ animations: 'disabled' }) });
      };
      const state = page.getByLabel(/の状態$/).last();
      api.refuseSaves = true;
      await state.selectOption('bought');
      await bar('保存の失敗', '保存できませんでした');
      if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) problems.add(`${width}px「${name}」：失敗の知らせが横にはみ出している`);
      await page.getByRole('button', { name: '取り消す' }).click();
      api.refuseSaves = false;
      api.holdSaves = true;
      await state.selectOption('bought');
      await bar('元に戻す', '「買った」にしました');
      api.holdSaves = false;
      await page.getByRole('button', { name: '元に戻す' }).click();
    }
    if (name.endsWith('お酒')) {
      await page.locator('main table button').first().click();
      await page.locator('main img').waitFor();
      await page.locator('main details').evaluateAll(all => all.forEach(one => { one.open = true; }));
      await check(page, width, `${name}（1件）`);
      await page.goBack();
    }
    if (name.endsWith('ニュース')) {
      const frame = await (await page.locator('main iframe').elementHandle()).contentFrame();
      const look = async label => {
        if (await frame.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) problems.add(`${width}px「${name}」：まとめが横にはみ出している（${label}）`);
        pictures.push({ width, name: `${name}（${label}）`, image: await page.screenshot({ animations: 'disabled' }) });
      };
      await frame.locator('summary').first().click();
      await look('詳細');
      const last = frame.locator('article').last();
      await last.scrollIntoViewIfNeeded();
      const day = frame.locator('.day > h1').last();
      if (Math.abs((await day.boundingBox()).y - (await page.locator('main iframe').boundingBox()).y) > 1) problems.add(`${width}px「${name}」：読んでいる記事の公開日が上に残らない`);
      if (await frame.locator('article').count() !== 50) problems.add(`${width}px「${name}」：50件そろっていない`);
      await look('最後');
    }
    if (name.endsWith('解説')) {
      await page.locator('main li button').first().click();
      const inside = page.frameLocator('main iframe');
      await inside.getByRole('button').click();
      if (await inside.getByRole('button').innerText() !== '動いた') problems.add(`${width}px「${name}」：解説の中のボタンが動かない`);
      await inside.locator('#leaks:not(:text("確認中"))').waitFor();
      const leaks = await inside.locator('#leaks').innerText();
      if (leaks !== 'なし') problems.add(`${width}px「${name}」：解説の中からできてしまう（${leaks}）`);
      await check(page, width, `${name}（1件）`);
      await page.goBack();
    }
  });

  // From here on every refresh fails. Old content may stay, but each screen has to say that it is old.
  api.down = true;
  await visitAll(page, name => page.locator('main [role="alert"]').filter({ hasText: /前回の内容|前に取得した内容/ }).first().waitFor()
    .catch(() => problems.add(`${width}px「${name}」：更新に失敗しても、古い内容だと表示しない`)));
  await close();
}

/** The API fails from the start: each screen has to say so instead of looking empty. */
async function lookDown(browser, url) {
  const { page, close } = await open(browser, url, WIDTHS[0], { down: true });
  await visitAll(page, name => page.locator('main [role="alert"]').first().waitFor()
    .catch(() => problems.add(`「${name}」：取得に失敗しても、そのことを表示しない`)));
  await close();
}

const dist = await mkdtemp(join(tmpdir(), 'portal-screens-'));
let server, browser;
try {
  await build({ root, logLevel: 'error', plugins: [fakeLogin], build: { outDir: dist, emptyOutDir: true } });
  server = await preview({ root, logLevel: 'error', build: { outDir: dist }, preview: { host: '127.0.0.1', port: 0 } });
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch();
  await Promise.all([...WIDTHS.map(width => look(browser, url, width)), lookDown(browser, url)]);
} finally {
  await browser?.close();
  await server?.close();
  await rm(dist, { recursive: true, force: true });
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
pictures.sort((a, b) => b.width - a.width);
for (const { width, name, image } of pictures) await writeFile(join(out, `${width}-${name}.png`), image);
// One file with everything inside, so that it opens on a phone.
await writeFile(join(out, 'screens.html'), `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PORTALの画面</title>
<style>body{margin:16px;font-family:sans-serif;background:#ddd}img{display:block;max-width:100%;margin:8px 0 32px}</style>
<h1>PORTALの画面</h1><p>データはすべて架空です。</p>
${pictures.map(({ width, name, image }) => `<h2>${name}（幅${width}）</h2><img width="${width}" alt="" src="data:image/png;base64,${image.toString('base64')}">`).join('\n')}</html>`);

console.log(`${pictures.length}枚を screens/out に保存しました。`);
if (problems.size) {
  console.error(`問題が${problems.size}件あります。\n${[...problems].map(problem => `- ${problem}`).join('\n')}`);
  process.exitCode = 1;
} else console.log('問題は見つかりませんでした。');
