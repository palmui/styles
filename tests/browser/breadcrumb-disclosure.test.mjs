import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium, firefox, webkit } from 'playwright'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')

const scenarios = [
  { width: 320, host: 200, align: 'left', root: 16 },
  { width: 320, host: 200, align: 'right', root: 16 },
  { width: 840, host: 640, align: 'left', root: 16 },
  { width: 840, host: 640, align: 'right', root: 16 },
  { width: 320, host: 288, align: 'left', root: 16, longHome: true },
  { width: 320, host: 288, align: 'left', root: 32 },
  { width: 320, host: 180, align: 'right', root: 16, longMenu: true },
  { width: 320, host: 140, align: 'right', root: 16, longMenu: true },
  { width: 840, host: 640, align: 'left', root: 32, longHome: true, longMenu: true }
]
const separator = '<li class="palm-ui-breadcrumb-separator" role="presentation" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" stroke="currentColor" fill="none"/></svg></li>'
const item = html => '<li class="palm-ui-breadcrumb-item">' + html + '</li>'
const link = (href,label) => '<a class="palm-ui-breadcrumb-link" href="' + href + '">' + label + '</a>'
const trail = ({ longHome, longMenu }, suffix = '') =>
  '<nav class="palm-ui-breadcrumb" aria-label="Path'+suffix+'" dir="ltr"><ol class="palm-ui-breadcrumb-list">' +
    item(link('#home'+suffix,longHome?'Internationalisierungseinstellungen':'Home')) + separator +
    item('<details class="palm-ui-breadcrumb-disclosure"><summary role="button" aria-label="Show hidden sections" aria-expanded="false">' +
      '<span class="palm-ui-breadcrumb-ellipsis" aria-hidden="true">…</span></summary><ul><li>' +
      link('#docs'+suffix,longMenu?'Internationalisierungsdokumentation':longHome?'Документация':'Documentation') + '</li><li>' +
      link('#buttons'+suffix,'Buttons') + '</li></ul></details>') + separator +
    item(link('#section'+suffix, 'Docs')) + separator + item('<span class="palm-ui-breadcrumb-page" aria-current="page">Guide</span>') +
  '</ol></nav>'

async function load(page, scenario, fallback = false, extra = '') {
  const { root, host, align } = scenario
  await page.setContent('<!doctype html><html data-palm-theme="paper"><meta charset="utf-8"><style>'+tokens+'\n'+styles+
    '\nhtml{font-size:'+root+'px}body{margin:16px;min-width:0}.trail-host{width:'+host+'px;max-width:100%;margin-inline-start:'+(align==='right'?'auto':'0')+';margin-block-end:24px}</style>'+
    '<body class="palm-ui"><button id="before">Before</button><div class="trail-host">'+trail(scenario)+'</div>'+extra+'<button id="after">After</button></body></html>')
  // Exercise the actual non-anchor base rules on engines with and without
  // anchor support, without changing any geometry declarations.
  if(fallback)await page.evaluate(()=>{
    for(const sheet of document.styleSheets){
      for(let i=sheet.cssRules.length-1;i>=0;i--){
        const rule=sheet.cssRules[i]
        if(rule instanceof CSSSupportsRule && rule.conditionText.includes('--palm-breadcrumb-summary'))sheet.deleteRule(i)
      }
    }
  })
  // The documented consumer recipe owns keyboard close/focus, not CSS.
  await page.evaluate(() => {
    for(const details of document.querySelectorAll('.palm-ui-breadcrumb-disclosure')){
      const summary=details.querySelector('summary')
      details.addEventListener('toggle',()=>summary.setAttribute('aria-expanded',String(details.open)))
      details.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&details.open){event.preventDefault();details.open=false;summary.focus()}
      })
      details.addEventListener('focusout',event=>{if(!details.contains(event.relatedTarget))details.open=false})
    }
  })
}
async function inspect(nav) {
  return nav.evaluate(el=>{
    const rect=node=>{
      const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}
    }
    const details=el.querySelector('details'), summary=details.querySelector('summary'), panel=details.querySelector('ul')
    const links=[...panel.querySelectorAll('a')].map(link=>{
      const range=document.createRange();range.selectNodeContents(link)
      return {box:rect(link),fragments:[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom})),visible:link.matches(':focus-visible')}
    })
    return {nav:rect(el),summary:rect(summary),panel:rect(panel),open:details.open,expanded:summary.getAttribute('aria-expanded'),links,
      focused:document.activeElement?.textContent?.trim(),scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,scrollX:window.scrollX,hash:location.hash}
  })
}
const inside = (a,b,margin=0)=>a.left>=b.left+margin-1&&a.right<=b.right-margin+1
const waitExpanded = (nav, expanded) => nav.locator('summary').evaluate(async (summary,expected)=>{
  for(let i=0;i<20&&summary.getAttribute('aria-expanded')!==expected;i++)await new Promise(resolve=>requestAnimationFrame(resolve))
},String(expanded))
function assertOpenGeometry(open, closed, width){
  assert.equal(open.open,true)
  assert.equal(open.expanded,'true')
  assert.deepEqual(open.nav,closed.nav,'opening does not move or stretch the trail')
  assert.deepEqual(open.summary,closed.summary,'opening preserves the trigger position')
  assert.ok(open.panel.width>0&&open.panel.height>0,JSON.stringify(open))
  assert.ok(open.panel.top>=open.summary.bottom-1&&open.panel.top<=open.summary.bottom+12,JSON.stringify(open))
  assert.ok(inside(open.panel,{left:0,right:width}),JSON.stringify(open))
  assert.equal(open.scrollWidth,width,JSON.stringify(open))
  assert.equal(open.scrollX,0)
  for(const link of open.links){
    assert.ok(inside(link.box,open.panel),JSON.stringify(open))
    // Include the 2px focus ring and 3px outline offset in the viewport.
    assert.ok(inside(link.box,{left:0,right:width},5),JSON.stringify(open))
    assert.ok(link.fragments.length>0,JSON.stringify(open))
    for(const fragment of link.fragments)assert.ok(inside(fragment,link.box)&&inside(fragment,{left:0,right:width}),JSON.stringify(open))
  }
}

test('Breadcrumb disclosure fits the viewport without disrupting the native keyboard trail',async t=>{
  const engine={chromium,firefox,webkit}[process.env.PALM_TEST_BROWSER||'chromium']
  const browser=await engine.launch(process.env.PALM_BROWSER_EXECUTABLE?{executablePath:process.env.PALM_BROWSER_EXECUTABLE}:{})
  t.after(()=>browser.close())
  for(const fallback of [false,true])for(const scenario of scenarios){
    await t.test((fallback?'fallback: ':'default: ')+JSON.stringify(scenario),async()=>{
      const page=await browser.newPage({viewport:{width:scenario.width,height:640},reducedMotion:'reduce'})
      try{
        await load(page,scenario,fallback)
        const nav=page.getByRole('navigation',{name:'Path'})
        const closed=await inspect(nav)
        assert.equal(closed.open,false);assert.equal(closed.expanded,'false')
        assert.equal(closed.scrollWidth,scenario.width)
        await page.keyboard.press('Tab');assert.equal(await page.locator('#before').evaluate(el=>el===document.activeElement),true)
        await page.keyboard.press('Tab');assert.equal(await nav.locator('a').first().evaluate(el=>el===document.activeElement),true)
        await page.keyboard.press('Tab');assert.equal(await nav.locator('summary').evaluate(el=>el===document.activeElement),true)
        await page.keyboard.press('Space');await waitExpanded(nav,true)
        const open=await inspect(nav)
        assertOpenGeometry(open,closed,scenario.width)
        const hasAnchors=await page.evaluate(()=>CSS.supports('anchor-scope: --palm-breadcrumb-summary')&&CSS.supports('inset-inline-start: anchor(start)'))
        if (fallback || !hasAnchors) assert.ok(Math.abs(open.panel.left-closed.nav.left)<=1,JSON.stringify(open))
        else if(scenario.host===640 && !scenario.longHome)assert.ok(Math.abs(open.panel.left-closed.summary.left)<=1,JSON.stringify(open))
        await page.keyboard.press('Tab')
        const focused=await inspect(nav)
        assert.equal(await nav.locator('ul a').first().evaluate(el=>el===document.activeElement),true)
        assert.equal(focused.links[0].visible,true)
        assertOpenGeometry(focused,closed,scenario.width)
        await page.keyboard.press('Escape');await waitExpanded(nav,false)
        const restored=await inspect(nav)
        assert.equal(restored.open,false);assert.equal(restored.expanded,'false');assert.equal(restored.scrollWidth,scenario.width)
        assert.equal(await nav.locator('summary').evaluate(el=>el===document.activeElement),true)
        await page.keyboard.press('Tab');assert.equal(await nav.getByRole('link',{name:'Docs',exact:true}).evaluate(el=>el===document.activeElement),true)
        await page.keyboard.press('Tab');assert.equal(await page.locator('#after').evaluate(el=>el===document.activeElement),true)
        assert.equal(await page.evaluate(()=>location.hash),'')
      }finally{await page.close()}
    })
  }
})

test('Multiple breadcrumb disclosures retain their own trigger and panel positions',async t=>{
  const engine={chromium,firefox,webkit}[process.env.PALM_TEST_BROWSER||'chromium']
  const browser=await engine.launch(process.env.PALM_BROWSER_EXECUTABLE?{executablePath:process.env.PALM_BROWSER_EXECUTABLE}:{})
  t.after(()=>browser.close())
  for(const fallback of [false,true]){
    await t.test(fallback?'fallback':'default',async()=>{
      const page=await browser.newPage({viewport:{width:840,height:640},reducedMotion:'reduce'})
      try{
        const scenario={width:840,host:640,align:'left',root:16}
        await load(page,scenario,fallback)
        const nav=page.getByRole('navigation',{name:'Path'})
        // Two details in one owning trail: their equal CSS anchor names must
        // never cause an earlier disclosure to attach to the later trigger.
        await nav.locator('ol').evaluate(list=>{
          const first=list.querySelector('li:has(details)')
          const second=first.cloneNode(true)
          second.querySelector('summary').setAttribute('aria-label','More hidden sections')
          first.after(second)
          // Native details itself owns activation; this second instance is
          // only used for anchor-scope geometry, so no additional controller.
        })
        const details=nav.locator('details'), first=details.nth(0), second=details.nth(1)
        const geometry=target=>target.evaluate(el=>{
          const summary=el.querySelector('summary').getBoundingClientRect(), panel=el.querySelector('ul').getBoundingClientRect()
          return {summary:{left:summary.left,bottom:summary.bottom},panel:{left:panel.left,top:panel.top,right:panel.right}}
        })
        const hasAnchors=await page.evaluate(()=>CSS.supports('anchor-scope: --palm-breadcrumb-summary')&&CSS.supports('inset-inline-start: anchor(start)'))
        await first.locator('summary').focus();await page.keyboard.press('Space')
        assert.equal(await first.evaluate(el=>el.open),true)
        const a=await geometry(first)
        assert.ok(a.panel.top>=a.summary.bottom-1 && a.panel.top<=a.summary.bottom+12)
        if(!fallback&&hasAnchors)assert.ok(Math.abs(a.panel.left-a.summary.left)<=1,JSON.stringify(a))
        await page.keyboard.press('Escape')
        await second.locator('summary').focus();await page.keyboard.press('Space')
        assert.equal(await second.evaluate(el=>el.open),true)
        const b=await geometry(second)
        assert.ok(b.summary.left>a.summary.left)
        assert.ok(b.panel.top>=b.summary.bottom-1 && b.panel.top<=b.summary.bottom+12)
        if(!fallback&&hasAnchors)assert.ok(Math.abs(b.panel.left-b.summary.left)<=1,JSON.stringify(b))
        else assert.equal(a.panel.left,b.panel.left)
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),840)
      }finally{await page.close()}
    })
  }
})
