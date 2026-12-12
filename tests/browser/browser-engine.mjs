import { chromium, firefox, webkit } from 'playwright'

export const engine = process.env.PALM_BROWSER || 'chromium'
const engines = { chromium, firefox, webkit }
if (!Object.hasOwn(engines, engine)) throw new Error('Unsupported PALM_BROWSER: ' + engine)

export async function launchBrowser() {
  const browser = await engines[engine].launch()
  console.log('PALM_BROWSER ' + engine + ' ' + browser.version())
  return browser
}
