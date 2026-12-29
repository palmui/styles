import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium, webkit } from 'playwright'
import { crop } from './paint.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')

async function fixture(t, html) {
  const engine = process.env.PALM_TEST_BROWSER === 'webkit' ? webkit : chromium
  const browser = await engine.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 720, height: 900 } })
  await page.setContent('<!doctype html><html data-palm-theme="midnight"><style>' + tokens + styles +
    '</style><body class="palm-ui"><main>' + html + '</main></body></html>')
  return page
}

function avatars(size, mixed) {
  const avatar = text => '<span class="palm-ui-avatar palm-ui-avatar--' + size +
    '"><span class="palm-ui-avatar__fallback">' + text + '</span></span>'
  const row = layout => '<ul class="palm-ui-avatar-group" data-layout="' + layout + '" data-size="' + size + '">' +
    ['WW', 'AB', 'CJ'].map(text => '<li class="palm-ui-avatar-group__item">' + avatar(text) + '</li>').join('') +
    '<li class="palm-ui-avatar-group__item"><span class="palm-ui-avatar palm-ui-avatar-group__overflow palm-ui-avatar--' +
    size + '">+8</span></li></ul>'
  const last = '<ul class="palm-ui-avatar-group" data-layout="stack" data-size="' + size + '">' +
    '<li class="palm-ui-avatar-group__item">' + avatar('AB') + '</li>' +
    '<li class="palm-ui-avatar-group__item">' + avatar('WW') + '</li></ul>'
  const group = avatar('WW') + row('row') + row('stack')
  return mixed ? group : '<div>' + group + last + '</div>'
}

for (const layout of ['separate rows', 'mixed sizes']) {
  test('avatar initials fit before the next stack item without truncation in ' + layout, async t => {
    const sizes = layout === 'mixed sizes' ? ['sm', 'md'] : ['sm', 'md', 'lg', 'xl']
    const page = await fixture(t, sizes.map(size => avatars(size, layout === 'mixed sizes')).join(''))
    await checkInitials(page)
  })
}

async function checkInitials(page) {
  for (const dir of ['ltr', 'rtl']) {
    await page.evaluate(dir => { document.documentElement.dir = dir }, dir)
    const failures = await page.locator('.palm-ui-avatar__fallback').evaluateAll(elements => elements.flatMap(el => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const text = range.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      const item = el.closest('li')
      const next = item?.nextElementSibling?.getBoundingClientRect()
      const clipped = text.left < box.left + parseFloat(style.paddingLeft) - 0.5
        || text.right > box.right - parseFloat(style.paddingRight) + 0.5
      const covered = next && (style.direction === 'rtl' ? text.left < next.right - 0.5 : text.right > next.left + 0.5)
      return clipped || covered ? [[el.textContent, el.parentElement.className, item?.parentElement.dataset.layout]] : []
    }))
    assert.deepEqual(failures, [], dir)
    // Disabling ellipsis must not reveal missing glyphs.
    const original = await crop(page, 'main')
    const reference = await page.addStyleTag({ content: '.palm-ui-avatar__fallback { overflow: visible; text-overflow: clip; }' })
    const unclipped = await crop(page, 'main')
    await reference.evaluate(el => el.remove())
    assert.equal(original.pixels.filter((pixel, i) => pixel.some((c, j) => c !== unclipped.pixels[i][j])).length, 0)
  }
}

test('localized profile actions and metadata stay inside a constrained card', async t => {
  const page = await fixture(t, `
    <article class="palm-ui-card palm-ui-profile-card">
      <header class="palm-ui-profile-card__header">
        <div class="palm-ui-profile-card__identity"><h2 class="palm-ui-card__heading">Alex Morgan</h2><span class="palm-ui-profile-card__verified">✓</span></div>
        <p class="palm-ui-card__description">Technical Documentation</p>
      </header>
      <dl class="palm-ui-profile-card__stats"><div class="palm-ui-profile-card__stat"><dt>Veröffentlichungen</dt><dd>1234</dd></div></dl>
      <footer class="palm-ui-profile-card__actions">
        <button class="palm-ui-button palm-ui-profile-card__contact"><span class="palm-ui-button__content"><span class="palm-ui-button__icon">✉</span>Persönliche Nachricht senden</span></button>
        <button class="palm-ui-button palm-ui-button--icon" aria-label="Save">+</button>
      </footer>
    </article>`)
  const failures = await page.evaluate(() => {
    const failures = []
    const host = document.querySelector('main')
    const article = host.querySelector('article')
    const label = host.querySelector('.palm-ui-button__content').lastChild
    for (const dir of ['ltr', 'rtl']) for (const size of [16, 32]) for (const width of [180, 220, 240, 288, 640]) {
      host.dir = dir
      host.style.width = width + 'px'
      document.documentElement.style.fontSize = size + 'px'
      for (const text of ['Contact', 'Persönliche Nachricht senden']) {
        label.data = text
        const rect = article.getBoundingClientRect()
        const inside = r => r.left >= rect.left - 1 && r.right <= rect.right + 1
        const range = document.createRange()
        range.selectNodeContents(label)
        const lines = range.getClientRects().length
        const valid = [...article.querySelectorAll('h2, p, dt, dd, button')].every(el => {
          range.selectNodeContents(el)
          return inside(el.getBoundingClientRect()) && [...range.getClientRects()].every(inside)
        })
        if (!valid || lines > (text === 'Contact' ? 2 : 8)) failures.push([dir, size, width, text, lines])
      }
    }
    return failures
  })
  assert.deepEqual(failures, [])
})
