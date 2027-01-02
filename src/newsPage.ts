// The published pages keep their own look and headings, so only their articles are taken and
// every day gets the same look here. The colors are those of src/index.css.
const STYLE = `
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;padding:0 16px 24px;background:#f7f6f3;color:#1a1a1a;font:16px/1.7 system-ui,sans-serif;overflow-wrap:anywhere}
.day{max-width:640px;margin:0 auto 24px}p{margin:12px 0}a{color:#b4532f}pre{overflow-x:auto}
.day>h1{position:sticky;top:0;z-index:1;margin:0 -16px;padding:10px 16px;background:#f7f6f3;border-bottom:1px solid #e4e1da;font-size:16px;line-height:24px}
article{margin-top:12px;padding:14px;border:1px solid #e4e1da;border-radius:12px;background:#fff}article.top{border:2px solid #b4532f}
h2{margin:4px 0;font-size:17px}.tag{color:#b4532f;font-size:13px;font-weight:700}
.use{margin-bottom:8px;padding-top:8px;border-top:1px solid #e4e1da}.sub{margin:0;color:#595959;font-size:13px}
details{margin:4px 0 8px}summary{display:flex;align-items:center;min-height:44px;color:#b4532f;font-weight:700;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary::after{content:"";width:7px;height:7px;margin:-4px 0 0 10px;border:solid;border-width:0 2px 2px 0;transform:rotate(45deg)}
details[open]>summary::after{margin-top:4px;transform:rotate(225deg)}
dl{margin:0 0 8px;padding:12px;border-radius:8px;background:#f7f6f3;font-size:15px}dt{font-weight:700}dd{margin:0 0 10px}dd:last-child{margin:0}`;

/** 1/1（金） */
export const dayLabel = (date: string) => new Date(`${date}T00:00:00Z`)
  .toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' })
  .replace('(', '（').replace(')', '）');

// Takes out what the day's heading replaces: the title, the line that repeats the top article and
// the dates of announcement. Anything else stays, so that an unexpected page is not hidden.
function articles(html: string) {
  const page = new window.DOMParser().parseFromString(html, 'text/html');
  const main = page.querySelector('main') ?? page.body;
  main.querySelectorAll(':scope > h1, :scope > p.sub, :scope > section > h3').forEach(element => element.remove());
  return main.innerHTML;
}

/** One page with every day, in the given order. */
export const newsPage = (days: { date: string; html: string }[]) =>
  `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${STYLE}</style></head><body>${
    days.map(({ date, html }) => `<section class="day"><h1>${dayLabel(date)}</h1>${articles(html)}</section>`).join('')}</body></html>`;
