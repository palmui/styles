import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium, firefox, webkit } from 'playwright'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const compound = 'Donaudampfschifffahrtsgesellschaftskapitänsausbildungsprogramm'

test('Field labels wrap without widening the input or losing native label activation', async t => {
  const engine = { chromium, firefox, webkit }[process.env.PALM_TEST_BROWSER || 'chromium']
  const browser = await engine.launch(process.env.PALM_BROWSER_EXECUTABLE ? { executablePath: process.env.PALM_BROWSER_EXECUTABLE } : {})
  t.after(() => browser.close())
  for (const width of [320, 840]) for (const dir of ['ltr', 'rtl']) {
    for (const content of ['compound label', 'spaced label', 'hint', 'error']) {
      await t.test(`${width}px, ${dir}, ${content}`, async () => {
        const page = await browser.newPage({ viewport: { width, height: 480 } })
        try {
          const label = content === 'compound label' ? compound : content === 'spaced label' ? 'Donau dampf schifffahrts gesellschafts kapitäns ausbildungs programm' : 'Code'
          const message = content === 'hint' || content === 'error' ? compound : 'Enter a code'
          await page.setContent(`<!doctype html><html dir="${dir}" data-palm-theme="paper"><meta charset="utf-8"><style>${tokens}\n${styles}\nbody{margin:0;min-width:0}form{width:${width === 320 ? 260 : 640}px;margin:30px auto}</style><body class="palm-ui"><form><div class="palm-ui-field"><label class="palm-ui-field__label" for="code">${label}</label><input id="code" name="code" class="palm-ui-input" value="abcdef" aria-describedby="message"><div class="palm-ui-field__footer"><span id="message" class="palm-ui-field__${content === 'error' ? 'error' : 'hint'}">${message}</span></div></div><button type="button">After</button></form></body></html>`)
          const labelLocator = page.locator('label')
          const geometry = await page.evaluate(() => {
            const field = document.querySelector('.palm-ui-field').getBoundingClientRect()
            const input = document.querySelector('input').getBoundingClientRect()
            const fragments = selector => {
              const range = document.createRange()
              range.selectNodeContents(document.querySelector(selector))
              return Array.from(range.getClientRects(), rect => ({ left: rect.left, right: rect.right }))
            }
            return { field: { left: field.left, right: field.right, width: field.width }, input: { left: input.left, right: input.right, width: input.width }, label: fragments('label'), message: fragments('#message'), scrollWidth: document.documentElement.scrollWidth }
          })
          assert.ok(Math.abs(geometry.input.width - geometry.field.width) <= 1, JSON.stringify(geometry))
          assert.ok(geometry.input.left >= geometry.field.left - 1 && geometry.input.right <= geometry.field.right + 1)
          for (const fragment of [...geometry.label, ...geometry.message]) {
            assert.ok(fragment.left >= geometry.field.left - 1 && fragment.right <= geometry.field.right + 1, JSON.stringify(geometry))
          }
          assert.equal(geometry.scrollWidth, width)
          if (width === 320 && content === 'compound label') assert.ok(geometry.label.length > 1, 'long label wraps')
          await labelLocator.click()
          assert.equal(await page.locator('input').evaluate(input => input === document.activeElement), true)
          await page.keyboard.press('Tab')
          assert.equal(await page.getByRole('button', { name: 'After' }).evaluate(button => button === document.activeElement), true)
          assert.deepEqual(await page.locator('form').evaluate(form => [...new FormData(form)]), [['code', 'abcdef']])
        } finally { await page.close() }
      })
    }
  }
})
