// portal.svg と release.svg を PNG にする。使い方は ../architecture.md を参照。
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

;(async () => {
  const font = path.dirname(require.resolve('@fontsource/noto-sans-jp/400.css'))
  const css = [400, 700]
    .map((w) => fs.readFileSync(path.join(font, `${w}.css`), 'utf8').replaceAll('./files/', `file://${font}/files/`))
    .join('')
  const browser = await chromium.launch()
  for (const name of ['portal', 'release']) {
    const svg = fs.readFileSync(path.join(__dirname, `${name}.svg`), 'utf8')
    const height = Number(svg.match(/height="(\d+)"/)[1])
    const page = path.join(__dirname, '.render.html')
    fs.writeFileSync(page, `<meta charset="utf-8"><style>${css}body{margin:0}</style>${svg}`)
    const tab = await browser.newPage({ viewport: { width: 760, height }, deviceScaleFactor: 2 })
    await tab.goto(`file://${page}`)
    await tab.evaluate(() => document.fonts.ready)
    await tab.waitForTimeout(800)
    await tab.screenshot({ path: path.join(__dirname, `${name}.png`) })
    await tab.close()
    fs.unlinkSync(page)
  }
  await browser.close()
})()
