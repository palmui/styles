import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'
import { themes, appearances } from './button-cases.mjs'
import { crop, contrast } from './paint.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const tones = ['white', 'accent', 'green', 'yellow', 'red', 'blue']
const variants = [...appearances, 'text']

function control(appearance, icon, busy) {
  const style = tones.includes(appearance) ? 'tone palm-ui-tone--' + appearance : appearance
  const loader = '<svg class="palm-ui-button__loader" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="30 8"/></svg>'
  return `<button class="palm-ui-button palm-ui-button--${style}${icon ? ' palm-ui-button--icon' : ''}"
      aria-label="Save" ${busy ? 'disabled aria-busy="true"' : 'aria-disabled="true"'}>
      <span class="palm-ui-button__content">${icon ? '+' : 'Save'}</span>${busy ? loader : ''}</button>`
}

test('disabled appearance preserves busy and keyboard cues', async t => {
  const browser = await chromium.launch(process.env.PALM_BROWSER_EXECUTABLE ? { executablePath: process.env.PALM_BROWSER_EXECUTABLE } : {})
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 800, height: 600 } })
  await page.setContent(`<!doctype html><html data-palm-theme="paper"><style>${tokens}\n${styles}
    body { background:var(--palm-color-bg-canvas); }
    main { display:grid; grid-template-columns:repeat(6, 112px); width:672px; grid-auto-rows:56px; place-items:center; }
    section { display:grid; place-items:center; width:144px; height:72px; }
  </style><body><main>${[false, true].flatMap(icon => variants.map(v => control(v, icon, true))).join('')}</main>
    <button id="before">Before</button><section>${control('primary', false, false)}</section>
    <section>${control('ghost', true, false)}</section><button id="after">After</button></body></html>`)
  const setTheme = theme => page.evaluate(name => { document.documentElement.dataset.palmTheme = name }, theme)
  for (const theme of themes) {
    await setTheme(theme)
    await t.test(`${theme} busy strokes contrast with the adjacent button interior`, async () => {
      const { pixels, width } = await crop(page, 'main')
      const failures = []
      for (let i = 0; i < variants.length * 2; i++) {
        const x = (i % 6) * 112 + 56
        const y = Math.floor(i / 6) * 56 + 28
        const center = pixels[y * width + x]
        let visible = 0
        for (let dy = -8; dy < 8; dy++) for (let dx = -8; dx < 8; dx++) {
          if (contrast(center, pixels[(y + dy) * width + x + dx]) >= 3) visible++
        }
        if (visible < 8) failures.push([i < variants.length ? 'Button' : 'IconButton', variants[i % variants.length], visible])
      }
      assert.deepEqual(failures, [])
    })
    await t.test(`${theme} focus remains visible when an action is unavailable`, async () => {
      await page.locator('#before').focus()
      for (const index of [0, 1]) {
        const button = page.locator('section button').nth(index)
        const resting = await crop(page, 'section', index)
        await page.keyboard.press('Tab')
        assert.equal(await button.evaluate(el => el.matches(':focus-visible')), true)
        const { pixels } = await crop(page, 'section', index)
        const bright = pixels.filter((rgb, i) => contrast(rgb, resting.pixels[i]) >= 3).length
        assert.ok(bright > 80, `focus on control ${index} changed ${bright} pixels by at least 3:1`)
      }
      await page.keyboard.press('Tab')
      assert.equal(await page.locator('#after').evaluate(el => el.matches(':focus')), true)
    })
  }
})
