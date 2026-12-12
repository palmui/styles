// Diagnostic only: distinguish CSS behavior from delayed native compatibility clicks.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { launchBrowser, engine } from './browser-engine.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const browser = await launchBrowser()
try {
  for (const styled of [false, true]) {
    for (const viewportMeta of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ...(engine === 'firefox' ? {} : { isMobile: true }), hasTouch: true, reducedMotion: 'reduce' })
      try {
        const meta = viewportMeta ? '<meta name="viewport" content="width=device-width, initial-scale=1">' : ''
        const css = (styled ? tokens + '\n' + styles + '\n' : '') + 'html,body{margin:0}main{height:100vh;display:grid;place-items:center}'
        await page.setContent('<!doctype html><meta charset="utf-8">' + meta + '<style>' + css + '</style><main' + (styled ? ' class="palm-ui"' : '') + '><button id="control" type="button"' + (styled ? ' class="palm-ui-button palm-ui-button--primary"' : '') + '><span class="palm-ui-button__content">Continue</span></button></main>')
        await page.mouse.move(5, 5)
        await page.evaluate(() => {
          window.trace = []
          for (const type of ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click']) {
            document.addEventListener(type, event => window.trace.push({ type, target: event.target.closest('button')?.id ?? event.target.tagName, time: performance.now(), trusted: event.isTrusted }), { capture: true })
          }
        })
        const control = page.locator('#control')
        const rect = await control.boundingBox()
        const viewport = await page.evaluate(() => ({ innerWidth, innerHeight, visualWidth: visualViewport.width, scale: visualViewport.scale, noHover: !matchMedia('(hover: hover)').matches }))
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
        const immediate = await page.evaluate(() => window.trace.slice())
        let observedClick = true
        try {
          await page.waitForFunction(() => window.trace.some(e => e.type === 'click' && e.target === 'control'), null, { timeout: 1500 })
        } catch (error) {
          if (error.name !== 'TimeoutError') throw error
          observedClick = false
        }
        const settled = await page.evaluate(() => window.trace.slice())
        console.log('TOUCH_DELIVERY ' + JSON.stringify({ engine, styled, viewportMeta, viewport, rect, immediate, observedClick, settled }))
      } finally {
        await page.close()
      }
    }
  }
} finally {
  await browser.close()
}
