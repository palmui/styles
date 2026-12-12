import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { launchBrowser } from './browser-engine.mjs'
import { themes } from './button-cases.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')

// The markup follows the existing native examples and Vue primitive structure.
function checkbox(variant, { disabled = false, mixed = false } = {}) {
  const mark = mixed ? ' palm-ui-checkbox__mixed' : variant === 'bounce' ? ' palm-ui-checkbox__tick' : ''
  const path = mixed ? 'M6 10.5h9' : variant === 'bounce' ? 'm5.5 10.5 3.4 3.4 6.6-6.8' : 'M5,10.75 L8.5,14.25 L19.4,2.3 C18.8333333,1.43333333 18.0333333,1 17,1 L4,1 C2.35,1 1,2.35 1,4 L1,17 C1,18.65 2.35,20 4,20 L17,20 C18.65,20 20,18.65 20,17 L20,7.99769186'
  return `<label class="palm-ui-checkbox" data-variant="${variant}"><span class="palm-ui-checkbox__box"><input type="checkbox" class="palm-ui-checkbox__input" name="choice" value="yes" ${disabled ? 'disabled' : ''}><svg viewBox="0 0 21 21" class="palm-ui-checkbox__mark${mark}" aria-hidden="true" focusable="false"><path d="${path}"/></svg>${variant === 'bounce' ? '<span class="palm-ui-checkbox__cover" aria-hidden="true"></span>' : ''}</span><span class="palm-ui-checkbox__label">Include option</span></label>`
}
function radio(id, checked = false, disabled = false) {
  return `<label class="palm-ui-radio"><input id="${id}" type="radio" class="palm-ui-radio__input" name="channel" value="${id}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span class="palm-ui-radio__indicator" aria-hidden="true"><span class="palm-ui-radio__dot"></span></span><span class="palm-ui-radio__label">${id}</span></label>`
}
async function open(page, theme, content, direction = 'ltr') {
  await page.setContent('<!doctype html><meta charset="utf-8"><html data-palm-theme="' + theme + '" dir="' + direction + '"><style>' + tokens + '\n' + styles + '</style><main class="palm-ui"><form id="form"><button id="before" type="button">Before</button><div style="padding:16px;display:grid;gap:12px;max-width:320px">' + content + '</div><button id="after" type="button">After</button></form></main>')
  await page.evaluate(() => {
    window.changes = []
    document.querySelector('#form').addEventListener('change', event => window.changes.push(event.target.value))
  })
}
// Click the visible label coordinates rather than asking Playwright to activate
// a disabled associated control. The browser, not the runner, must reject it.
async function clickDisabledLabel(page, label) {
  await label.scrollIntoViewIfNeeded()
  const rect = await label.boundingBox()
  assert.ok(rect && rect.width > 0 && rect.height > 0, 'disabled label remains visible')
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2)
}
async function checkboxState(control) {
  return control.evaluate(el => {
    const svg = el.nextElementSibling
    const mark = getComputedStyle(svg)
    const path = svg.querySelector('path')
    const checkStroke = path.isPointInStroke(new DOMPoint(6.75, 12.5))
    const cover = el.parentElement.querySelector('.palm-ui-checkbox__cover')
    const input = getComputedStyle(el)
    return { checked: el.checked, mixed: el.indeterminate, disabled: el.disabled, focus: el.matches(':focus-visible'), outline: input.outlineStyle, outlineWidth: parseFloat(input.outlineWidth), checkStroke, scale: mark.scale, opacity: Number(mark.opacity), cover: cover ? getComputedStyle(cover).scale : null, motion: el.parentElement.getAnimations({ subtree: true }).length }
  })
}
function assertChecked(state, variant, checked, context) {
  assert.equal(state.checked, checked, context + ': native state')
  if (variant === 'bounce') {
    assert.equal(Number(state.scale), checked ? 1 : 0, context + ': tick scale')
    assert.equal(Number(state.cover), checked ? 0 : 1, context + ': cover scale')
  } else {
    // A point on the first diagonal of the native outline check must be
    // painted only when checked (SVG's native stroke hit test respects dashes).
    assert.equal(state.checkStroke, checked, context + ': visible check stroke')
  }
  assert.equal(state.motion, 0, context + ': reduced motion')
}

for (const variant of ['outline', 'bounce']) {
  test('native checkbox ' + variant + ' reflects keyboard, label, reset and disabled state', async t => {
    const browser = await launchBrowser()
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    for (const theme of themes) {
      await open(page, theme, checkbox(variant))
      const control = page.getByRole('checkbox', { name: 'Include option' })
      const context = theme + '/' + variant
      assertChecked(await checkboxState(control), variant, false, context + ' initially')
      await page.locator('#before').focus()
      await page.keyboard.press('Tab')
      const focused = await checkboxState(control)
      assert.equal(focused.focus, true, context + ': keyboard focus')
      assert.equal(focused.outline, 'solid', context + ': focus visible')
      assert.ok(focused.outlineWidth > 0, context + ': outline width')
      await page.keyboard.press('Space')
      assertChecked(await checkboxState(control), variant, true, context + ' keyboard checked')
      assert.deepEqual(await page.evaluate(() => window.changes), ['yes'], context + ': one native change')
      await page.locator('.palm-ui-checkbox__label').click()
      assertChecked(await checkboxState(control), variant, false, context + ' label unchecked')
      assert.deepEqual(await page.evaluate(() => window.changes), ['yes', 'yes'], context + ': one label change')
      await page.locator('.palm-ui-checkbox__label').click()
      assertChecked(await checkboxState(control), variant, true, context + ' label checked')
      assert.equal(await page.evaluate(() => new FormData(document.querySelector('#form')).get('choice')), 'yes')
      await page.locator('#form').evaluate(form => form.reset())
      assertChecked(await checkboxState(control), variant, false, context + ' reset')
      await control.evaluate(el => el.disabled = true)
      await clickDisabledLabel(page, page.locator('.palm-ui-checkbox__label'))
      assertChecked(await checkboxState(control), variant, false, context + ' disabled')
      assert.deepEqual(await page.evaluate(() => window.changes), ['yes', 'yes', 'yes'], context + ': reset and disabled do not activate')
      await page.locator('#before').focus()
      await page.keyboard.press('Tab')
      assert.equal(await page.locator('#after').evaluate(el => el === document.activeElement), true, context + ': disabled control skipped')
    }
  })
}

test('native mixed checkbox indicator reflects the renderer-provided indeterminate state', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  for (const theme of themes) for (const variant of ['outline', 'bounce']) {
    await open(page, theme, checkbox(variant, { mixed: true }))
    const control = page.getByRole('checkbox', { name: 'Include option' })
    assert.equal((await checkboxState(control)).opacity, 0, theme + '/' + variant + ': no false mixed mark')
    await control.evaluate(el => { el.indeterminate = true })
    const state = await checkboxState(control)
    assert.equal(state.mixed, true)
    assert.equal(state.opacity, 1, theme + '/' + variant + ': visible mixed mark')
    if (variant === 'bounce') assert.equal(Number(state.cover), 0, 'cover must not obscure mixed mark')
    assert.equal(state.motion, 0)
    await control.evaluate(el => { el.indeterminate = false })
    assert.equal((await checkboxState(control)).opacity, 0, theme + '/' + variant + ': mixed mark clears')
  }
})

async function radioState(control) {
  return control.evaluate(el => {
    const indicator = el.nextElementSibling
    const s = getComputedStyle(indicator)
    return { checked: el.checked, focus: el === document.activeElement, outline: s.outlineStyle, outlineWidth: parseFloat(s.outlineWidth), dot: Number(getComputedStyle(indicator.firstElementChild).opacity), dotWidth: parseFloat(getComputedStyle(indicator.firstElementChild).width) }
  })
}

test('native radio indicator follows keyboard group selection, label and form reset', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  for (const theme of themes) {
    await open(page, theme, radio('email', true) + radio('push') + radio('disabled', false, true))
    const email = page.getByRole('radio', { name: 'email' }), push = page.getByRole('radio', { name: 'push' }), disabled = page.getByRole('radio', { name: 'disabled' })
    const assertSelection = async selected => {
      for (const [name, control] of [['email', email], ['push', push], ['disabled', disabled]]) {
        const state = await radioState(control)
        assert.equal(state.checked, name === selected, theme + '/' + name + ': native selection')
        assert.equal(state.dot, name === selected ? 1 : 0, theme + '/' + name + ': rendered indicator')
        assert.ok(state.dotWidth > 0, theme + '/' + name + ': nonzero indicator')
      }
      assert.equal(await page.evaluate(() => new FormData(document.querySelector('#form')).get('channel')), selected)
    }
    await assertSelection('email')
    await page.locator('#before').focus()
    await page.keyboard.press('Tab')
    const assertFocus = async (control, previous) => {
      const state = await radioState(control)
      assert.equal(state.focus, true, theme + ': native focus owner')
      assert.equal(state.outline, 'solid', theme + ': visible focus outline')
      assert.ok(state.outlineWidth > 0, theme + ': nonzero focus outline')
      assert.equal((await radioState(previous)).outline, 'none', theme + ': previous radio has no stale outline')
    }
    await assertFocus(email, push)
    // WebKit can move actual keyboard focus without matching :focus-visible.
    // Verify the visible cue and actual owner, not that browser heuristic.
    for (const [key, name, control, previous] of [['ArrowRight', 'push', push, email], ['ArrowLeft', 'email', email, push], ['ArrowRight', 'push', push, email]]) {
      await page.keyboard.press(key)
      await assertSelection(name)
      await assertFocus(control, previous)
    }
    await page.keyboard.press('Tab')
    assert.equal(await page.locator('#after').evaluate(el => el === document.activeElement), true, theme + ': keyboard can leave group')
    assert.equal((await radioState(push)).outline, 'none', theme + ': focus outline clears on leaving group')
    await clickDisabledLabel(page, page.locator('label').filter({ has: disabled }).locator('.palm-ui-radio__label'))
    await assertSelection('push')
    await page.locator('label').filter({ has: email }).locator('.palm-ui-radio__label').click()
    await assertSelection('email')
    await page.locator('label').filter({ has: push }).locator('.palm-ui-radio__label').click()
    await assertSelection('push')
    await page.locator('#form').evaluate(form => form.reset())
    await assertSelection('email')
    assert.deepEqual(await page.evaluate(() => window.changes), ['push', 'email', 'push', 'email', 'push'], theme + ': native changes only')
  }
})

async function systemColors(page) {
  assert.equal(await page.evaluate(() => matchMedia('(forced-colors: active)').matches), true, 'forced colors is active')
  // Resolve system colors in this engine and mode, independently of Palm UI.
  return page.evaluate(() => Object.fromEntries(['Canvas', 'CanvasText', 'Highlight', 'HighlightText'].map(name => {
    const probe = document.createElement('span')
    probe.style.forcedColorAdjust = 'none'
    probe.style.color = name
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return [name, color]
  })))
}

for (const variant of ['outline', 'bounce']) {
  test('forced colors keep native ' + variant + ' checkbox marks and focus visible', async t => {
    const browser = await launchBrowser()
    t.after(() => browser.close())
    for (const [theme, colorScheme] of [['midnight', 'dark'], ['paper', 'light']]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, forcedColors: 'active', colorScheme, reducedMotion: 'reduce' })
      try {
        for (const mixed of [false, true]) {
          await open(page, theme, checkbox(variant, { mixed }))
          const system = await systemColors(page)
          const control = page.getByRole('checkbox', { name: 'Include option' })
          const context = theme + '/' + variant + '/' + (mixed ? 'mixed' : 'checked')
          const appearance = () => control.evaluate(el => {
            const input = getComputedStyle(el), mark = getComputedStyle(el.nextElementSibling)
            const cover = el.parentElement.querySelector('.palm-ui-checkbox__cover')
            return { border: input.borderTopColor, background: input.backgroundColor, outline: input.outlineStyle, outlineWidth: parseFloat(input.outlineWidth), outlineColor: input.outlineColor, stroke: mark.stroke, coverBorder: cover ? getComputedStyle(cover).borderTopColor : null, coverBackground: cover ? getComputedStyle(cover).backgroundColor : null }
          })
          const rest = await appearance()
          if (variant === 'outline') assert.equal(rest.border, system.CanvasText, context + ': unchecked boundary')
          else {
            assert.equal(rest.coverBorder, system.CanvasText, context + ': unchecked cover boundary')
            assert.equal(rest.coverBackground, system.Canvas, context + ': unchecked cover background')
          }
          await page.locator('#before').focus()
          await page.keyboard.press('Tab')
          assert.equal(await control.evaluate(el => el === document.activeElement), true, context + ': native focus')
          if (mixed) await control.evaluate(el => { el.indeterminate = true })
          else await page.keyboard.press('Space')
          const active = await appearance(), state = await checkboxState(control)
          assert.equal(active.outline, 'solid', context + ': focus visible')
          assert.ok(active.outlineWidth > 0, context + ': focus width')
          assert.equal(active.outlineColor, system.Highlight, context + ': focus color')
          if (variant === 'outline') {
            assert.equal(active.border, system.Highlight, context + ': active boundary')
            assert.equal(active.stroke, system.Highlight, context + ': active mark color')
          } else {
            assert.equal(active.background, system.Highlight, context + ': active fill')
            assert.equal(active.stroke, system.HighlightText, context + ': mark on active fill')
          }
          if (mixed) {
            assert.equal(state.mixed, true)
            assert.equal(state.opacity, 1, context + ': visible mixed mark')
            if (variant === 'bounce') assert.equal(Number(state.cover), 0, context + ': mixed cover clears')
          } else assertChecked(state, variant, true, context)
          assert.equal(state.motion, 0)
        }
      } finally { await page.close() }
    }
  })
}

test('forced colors preserve radio selection and keyboard focus with system colors', async t => {
  const browser = await launchBrowser()
  t.after(() => browser.close())
  for (const [theme, colorScheme] of [['midnight', 'dark'], ['paper', 'light']]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, forcedColors: 'active', colorScheme, reducedMotion: 'reduce' })
    try {
      await open(page, theme, radio('email', true) + radio('push'))
      const system = await systemColors(page)
      const appearance = id => page.locator('#' + id).evaluate(el => {
        const indicator = el.nextElementSibling, s = getComputedStyle(indicator), dot = getComputedStyle(indicator.firstElementChild)
        return { checked: el.checked, border: s.borderTopColor, background: s.backgroundColor, outline: s.outlineStyle, outlineColor: s.outlineColor, outlineWidth: parseFloat(s.outlineWidth), dot: dot.backgroundColor, dotOpacity: Number(dot.opacity) }
      })
      const selected = await appearance('email'), unselected = await appearance('push')
      assert.equal(selected.checked, true)
      assert.equal(selected.border, system.Highlight, theme + ': selected boundary')
      assert.equal(selected.background, system.Canvas, theme + ': selected surface')
      assert.equal(selected.dot, system.Highlight, theme + ': selected dot color')
      assert.equal(selected.dotOpacity, 1, theme + ': selected dot visible')
      assert.equal(unselected.checked, false)
      assert.equal(unselected.border, system.CanvasText, theme + ': unselected boundary')
      assert.equal(unselected.dotOpacity, 0, theme + ': unselected dot hidden')
      await page.locator('#before').focus()
      await page.keyboard.press('Tab')
      assert.equal(await page.locator('#email').evaluate(el => el === document.activeElement), true)
      const focused = await appearance('email')
      assert.equal(focused.outline, 'solid', theme + ': native focus outline')
      assert.ok(focused.outlineWidth > 0)
      assert.equal(focused.outlineColor, system.Highlight, theme + ': system focus color')
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.locator('#push').evaluate(el => el === document.activeElement), true, theme + ': focus follows keyboard selection')
      const next = await appearance('push'), previous = await appearance('email')
      assert.equal(next.checked, true)
      assert.equal(next.dotOpacity, 1)
      assert.equal(next.dot, system.Highlight)
      assert.equal(next.outline, 'solid', theme + ': focus remains visible after arrow navigation')
      assert.ok(next.outlineWidth > 0)
      assert.equal(next.outlineColor, system.Highlight, theme + ': moved system focus color')
      assert.equal(previous.checked, false)
      assert.equal(previous.outline, 'none', theme + ': previous outline clears')
    } finally { await page.close() }
  }
})
