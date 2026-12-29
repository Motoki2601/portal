// portal.svg を portal.png にする。使い方は ../architecture.md を参照。
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

;(async () => {
  const font = path.dirname(require.resolve('@fontsource/noto-sans-jp/400.css'))
  const css = [400, 700]
    .map((w) => fs.readFileSync(path.join(font, `${w}.css`), 'utf8').replaceAll('./files/', `file://${font}/files/`))
    .join('')
  const page = path.join(__dirname, '.render.html')
  fs.writeFileSync(page, `<meta charset="utf-8"><style>${css}body{margin:0}</style>${fs.readFileSync(path.join(__dirname, 'portal.svg'), 'utf8')}`)
  const browser = await chromium.launch()
  const tab = await browser.newPage({ viewport: { width: 760, height: 1130 }, deviceScaleFactor: 2 })
  await tab.goto(`file://${page}`)
  await tab.evaluate(() => document.fonts.ready)
  await tab.waitForTimeout(800)
  await tab.screenshot({ path: path.join(__dirname, 'portal.png') })
  await browser.close()
  fs.unlinkSync(page)
})()
