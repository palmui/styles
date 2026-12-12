import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { launchBrowser } from './browser-engine.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const markup = `<main class="palm-ui" dir="ltr">
  <label class="palm-ui-switch"><input id="ltr" class="palm-ui-switch__input" type="checkbox"> LTR</label>
  <section dir="rtl">
    <label class="palm-ui-switch"><input id="inherited-rtl" class="palm-ui-switch__input" type="checkbox"> RTL</label>
    <section dir="ltr"><label class="palm-ui-switch"><input id="nested-ltr" class="palm-ui-switch__input" type="checkbox"> Nested LTR</label></section>
  </section>
  <label class="palm-ui-switch"><input dir="rtl" id="own-rtl" class="palm-ui-switch__input" type="checkbox"> Own RTL</label>
</main>`

// Measure the settled rendered thumb box, not the spelling of a CSS selector.
async function geometry(control) {
  return control.evaluate(el => {
    const thumb = getComputedStyle(el, '::before')
    const left = parseFloat(thumb.left), right = parseFloat(thumb.right)
    const width = parseFloat(thumb.width), track = el.clientWidth
    const translateX = thumb.transform === 'none' ? 0 : new DOMMatrixReadOnly(thumb.transform).m41
    const x = (Number.isFinite(left) ? left : track - right - width) + translateX
    return { checked: el.checked, direction: getComputedStyle(el).direction, x, width, track,
      focus: el.matches(':focus-visible'), outline: getComputedStyle(el).outlineStyle }
  })
}

function assertThumb(state, checked, direction, context) {
  assert.equal(state.direction, direction, context + ': effective direction')
  assert.equal(state.checked, checked, context + ': native state')
  assert.ok(state.width > 0 && state.track > state.width, context + ': visible thumb')
  assert.ok(state.x >= -0.5 && state.x + state.width <= state.track + 0.5,
    context + ': thumb stays inside track: ' + JSON.stringify(state))
  const center = state.x + state.width / 2
  const physicalRight = direction === 'rtl' ? !checked : checked
  assert.ok(physicalRight ? center > state.track / 2 : center < state.track / 2,
    context + ': thumb on correct inline side')
}

test('native switch follows its own effective direction, including nested direction overrides', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.setContent('<!doctype html><meta charset="utf-8"><style>' + tokens + '\n' + styles + '</style>' + markup)
  for (const [id, direction] of [['ltr', 'ltr'], ['inherited-rtl', 'rtl'], ['nested-ltr', 'ltr'], ['own-rtl', 'rtl']]) {
    const control = page.locator('#' + id)
    assertThumb(await geometry(control), false, direction, id + ' unchecked')
    await page.keyboard.press('Tab')
    assert.equal(await control.evaluate(el => el === document.activeElement), true, id + ': native tab order')
    await page.keyboard.press('Space')
    const checked = await geometry(control)
    assertThumb(checked, true, direction, id + ' checked')
    assert.equal(checked.focus, true, id + ': keyboard focus')
    assert.equal(checked.outline, 'solid', id + ': focus indicator')
  }
  // Changing the native direction of a checked control must also update its geometry.
  const own = page.locator('#own-rtl')
  await own.evaluate(el => el.dir = 'ltr')
  assertThumb(await geometry(own), true, 'ltr', 'direction changed while checked')
  await page.keyboard.press('Space')
  assertThumb(await geometry(own), false, 'ltr', 'changed direction unchecked')
})
