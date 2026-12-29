import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'
import { crop, contrast } from './paint.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')

function spinner(variant, tone) {
  const part = variant === 'orbit' ? '<span class="palm-ui-spinner__part"></span>' :
    `<svg viewBox="0 0 40 40">
      <circle class="palm-ui-spinner__track" cx="20" cy="20" r="16"/>
      <circle class="palm-ui-spinner__arc" cx="20" cy="20" r="16" pathLength="100"/>
    </svg>`
  return `<span class="palm-ui-spinner" data-variant="${variant}" data-size="lg" data-tone="${tone}">${part}</span>`
}

function progress(value) {
  return `<div class="palm-ui-progress" data-variant="ring" data-size="lg" data-tone="blue">
    <svg class="palm-ui-progress__ring" viewBox="0 0 40 40">
      <circle class="palm-ui-progress__ring-track" cx="20" cy="20" r="17"/>
      <circle class="palm-ui-progress__ring-fill" cx="20" cy="20" r="17" pathLength="100"
        opacity="${value === 0 ? 0 : 1}" stroke-dasharray="${value} 100"/>
    </svg>
  </div>`
}

function bar(buffer, dir) {
  return `<div class="palm-ui-progress" data-variant="bar" data-size="lg" data-tone="blue" dir="${dir}"
    style="--palm-ui-progress-value: .35; --palm-ui-progress-buffer: ${buffer}">
    <div class="palm-ui-progress__track">
      ${buffer ? '<span class="palm-ui-progress__buffer"></span>' : ''}
      <span class="palm-ui-progress__fill"></span>
    </div>
  </div>`
}

function distinct(first, second, from = 0, to = 1) {
  assert.equal(first.pixels.length, second.pixels.length)
  return first.pixels.filter((rgb, i) => {
    const x = (i % first.width) / first.width
    if (x < from || x >= to) return false
    return contrast(rgb, second.pixels[i]) >= 3
  }).length
}

test('forced-color indicator paint', async t => {
  const browser = await chromium.launch(process.env.PALM_BROWSER_EXECUTABLE ? { executablePath: process.env.PALM_BROWSER_EXECUTABLE } : {})
  t.after(() => browser.close())
  for (const [theme, colorScheme] of [['midnight', 'light'], ['paper', 'dark']]) {
    const page = await browser.newPage({ forcedColors: 'active', colorScheme, reducedMotion: 'reduce' })
    const tones = ['white', 'blue', 'yellow']
    await page.setContent(`<!doctype html><html data-palm-theme="${theme}"><style>${tokens}\n${styles}
      body { display: grid; row-gap: 8px; width: 320px; background: Canvas; }
      #sample { width: 8px; height: 8px; background: Highlight; forced-color-adjust: none; }
    </style><body><div id="sample"></div>
      ${tones.map(tone => spinner('orbit', tone)).join('')}
      ${spinner('ring', 'blue')}
      ${[0, 35, 100].map(progress).join('')}
      ${['ltr', 'rtl'].flatMap(dir => [0, 0.5, 0.75].map(value => bar(value, dir))).join('')}
    </body></html>`)
    await t.test(`${colorScheme} orbit marker uses system Highlight in every tone`, async () => {
      const expected = (await crop(page, '#sample')).pixels[0]
      for (const [index, tone] of tones.entries()) {
        const { pixels } = await crop(page, '.palm-ui-spinner[data-variant=orbit]', index)
        const count = pixels.filter(pixel => pixel.every((c, i) => c === expected[i])).length
        assert.ok(count >= 8, `${tone} has ${count} pixels of system Highlight`)
      }
    })
    await t.test(`${colorScheme} buffer length is visible in both directions`, async () => {
      for (const [index, dir] of ['ltr', 'rtl'].entries()) {
        const bars = await Promise.all([0, 1, 2].map(n => crop(page, `[dir=${dir}] .palm-ui-progress__track`, n)))
        const [empty, half, longer] = bars
        const range = (a, b) => index ? [1 - b, 1 - a] : [a, b]
        assert.ok(distinct(empty, half, ...range(0.37, 0.48)) > 60)
        assert.ok(distinct(half, longer, ...range(0.52, 0.73)) > 100)
        assert.equal(distinct(half, longer, ...range(0.78, 0.95)), 0)
        assert.equal(distinct(empty, longer, ...range(0.04, 0.30)), 0)
      }
    })
    await t.test(`${colorScheme} progress arc stands out from the track`, async () => {
      const [empty, partial, full] = await Promise.all([0, 1, 2].map(i => crop(page, '.palm-ui-progress__ring', i)))
      assert.ok(distinct(empty, partial) > 160)
      assert.ok(distinct(partial, full) > 350)
    })
    await t.test(`${colorScheme} spinner arc stands out from the underlying track`, async () => {
      const selector = '.palm-ui-spinner[data-variant=ring] svg'
      const ring = await crop(page, selector)
      await page.locator(selector + ' .palm-ui-spinner__arc').evaluate(arc => { arc.style.visibility = 'hidden' })
      const track = await crop(page, selector)
      assert.ok(distinct(ring, track) > 20)
    })
    await page.close()
  }
})
