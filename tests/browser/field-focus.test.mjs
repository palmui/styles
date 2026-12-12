import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { launchBrowser } from './browser-engine.mjs'
import { themes } from './button-cases.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const markup = state => `<main class="palm-ui" style="padding:16px;display:grid;gap:16px;max-width:320px">
  <button id="start">Start</button>
  <input id="input" aria-label="Input" aria-invalid="${state}" class="palm-ui-input" value="example">
  <select id="select" aria-label="Select" aria-invalid="${state}" class="palm-ui-select"><option>Choice</option></select>
  <textarea id="textarea" aria-label="Text" aria-invalid="${state}" class="palm-ui-textarea">Text</textarea>
  <button id="end">End</button>
  <span id="error-color" style="color:var(--palm-field-invalid)"></span>
  <span id="focus-color" style="color:var(--palm-color-focus)"></span>
</main>`

const appearance = control => control.evaluate(el => {
  const s = getComputedStyle(el)
  return { border: s.borderTopColor, background: s.backgroundColor, outline: s.outlineStyle,
    width: parseFloat(s.outlineWidth), outlineColor: s.outlineColor, shadow: s.boxShadow,
    keyboard: el.matches(':focus-visible'), active: document.activeElement === el }
})

test('invalid native fields retain the error border and a distinct visible keyboard focus indicator', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  for (const theme of themes) {
    for (const state of ['true', 'grammar', 'spelling']) {
      await page.setContent('<!doctype html><meta charset="utf-8"><html data-palm-theme="' + theme + '"><style>' + tokens + '\n' + styles + '</style>' + markup(state))
      const error = await page.locator('#error-color').evaluate(el => getComputedStyle(el).color)
      const focus = await page.locator('#focus-color').evaluate(el => getComputedStyle(el).color)
      assert.notEqual(error, focus, theme + ': distinct semantic colors')
      await page.locator('#start').focus()
      let previous
      for (const id of ['input', 'select', 'textarea']) {
        const control = page.locator('#' + id)
        const context = theme + '/' + state + '/' + id
        const rest = await appearance(control)
        assert.equal(rest.border, error, context + ': error border at rest')
        assert.equal(rest.keyboard, false, context + ': initially unfocused')
        await page.keyboard.press('Tab')
        const current = await appearance(control)
        assert.equal(current.active, true, context + ': native tab order')
        assert.equal(current.keyboard, true, context + ': keyboard focus')
        assert.equal(current.border, error, context + ': focused error border retained')
        assert.equal(current.outline, 'solid', context + ': visible focus outline')
        assert.ok(current.width >= 1, context + ': nonzero focus outline')
        assert.equal(current.outlineColor, focus, context + ': focus uses the semantic focus role')
        if (previous) assert.equal((await appearance(previous)).keyboard, false, context + ': focus released from previous field')
        previous = control
      }
      await page.keyboard.press('Tab')
      assert.equal(await page.locator('#end').evaluate(el => document.activeElement === el), true, theme + '/' + state + ': tab can leave fields')
      for (const id of ['input', 'select', 'textarea']) {
        const rest = await appearance(page.locator('#' + id))
        assert.equal(rest.outline, 'none', theme + '/' + state + '/' + id + ': focus outline removed after leaving')
        assert.equal(rest.border, error, theme + '/' + state + '/' + id + ': error border retained after leaving')
      }
    }
  }
})
