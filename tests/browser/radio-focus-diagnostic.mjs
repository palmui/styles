// Native differential: record focus ownership separately from the visible cue.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { launchBrowser, engine } from './browser-engine.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const browser = await launchBrowser()
try {
  for (const styled of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    try {
      const radio = (id, checked = false, disabled = false) => '<label' + (styled ? ' class="palm-ui-radio"' : '') + '><input id="' + id + '" type="radio" name="channel" value="' + id + '"' + (styled ? ' class="palm-ui-radio__input"' : '') + (checked ? ' checked' : '') + (disabled ? ' disabled' : '') + '><span' + (styled ? ' class="palm-ui-radio__indicator"' : '') + ' aria-hidden="true"><span' + (styled ? ' class="palm-ui-radio__dot"' : '') + '></span></span><span>' + id + '</span></label>'
      await page.setContent('<!doctype html><meta charset="utf-8"><style>' + (styled ? tokens + '\n' + styles : '') + '</style><main' + (styled ? ' class="palm-ui"' : '') + '><button id="before">Before</button><div style="padding:16px;display:grid;gap:12px;max-width:320px">' + radio('email', true) + radio('push') + radio('disabled', false, true) + '</div><button id="after">After</button></main>')
      await page.evaluate(() => {
        window.trace = []
        for (const type of ['keydown', 'keyup', 'focusin', 'focusout', 'change', 'click']) {
          document.addEventListener(type, event => window.trace.push({ type, target: event.target.id, key: event.key, active: document.activeElement?.id, trusted: event.isTrusted }), { capture: true })
        }
      })
      const snapshot = () => page.evaluate(() => ({ active: document.activeElement.id, radios: [...document.querySelectorAll('input')].map(el => {
        const input = getComputedStyle(el), indicator = getComputedStyle(el.nextElementSibling)
        return { id: el.id, checked: el.checked, focus: el.matches(':focus'), focusVisible: el.matches(':focus-visible'), inputOutline: input.outlineStyle, inputOutlineWidth: input.outlineWidth, indicatorOutline: indicator.outlineStyle, indicatorOutlineWidth: indicator.outlineWidth }
      }), events: window.trace.slice() }))
      const samples = []
      await page.locator('#before').focus()
      await page.keyboard.press('Tab')
      samples.push({ action: 'Tab', ...await snapshot() })
      await page.keyboard.press('ArrowRight')
      samples.push({ action: 'ArrowRight', ...await snapshot() })
      await page.keyboard.press('ArrowLeft')
      samples.push({ action: 'ArrowLeft', ...await snapshot() })
      await page.locator('label').filter({ has: page.locator('#push') }).locator('span').last().click()
      samples.push({ action: 'label click', ...await snapshot() })
      console.log('RADIO_FOCUS ' + JSON.stringify({ engine, styled, samples }))
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
