import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { engine, launchBrowser } from './browser-engine.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
import { themes, effects, cases, appearances, sizes, isUnderline } from './button-cases.mjs'
const moving = {'soft-shadow-lift':[0,-2],'hard-shadow-lift':[-3,-3],'shadow-press':[4,4],'shadow-slide':[3,-3]}
const fixture = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+tokens+'\n'+styles+'\nhtml,body{margin:0;}body{min-height:100vh;}.test-stage{height:100vh;display:grid;place-items:center;}#outside{position:absolute;top:8px;left:8px;}</style><main class="palm-ui test-stage"><button id="outside">Outside</button><button id="control" type="button"></button></main>'

async function open(page) {
  await page.setContent(fixture)
  await page.evaluate(()=>{window.activations=0;document.querySelector('#control').addEventListener('click',()=>window.activations++)})
}
async function configure(page,{effect,icon,theme='midnight',appearance='primary',size='md'}) {
  await page.mouse.move(5,5)
  await page.evaluate(({effect,icon,theme,appearance,size})=>{
    document.documentElement.dataset.palmTheme=theme
    const button=document.querySelector('#control')
    button.blur()
    button.disabled=false
    button.removeAttribute('aria-disabled')
    button.removeAttribute('aria-busy')
    button.className='palm-ui-button'
    const tones=['white','accent','green','yellow','red','blue']
    if(tones.includes(appearance))button.classList.add('palm-ui-button--tone','palm-ui-tone--'+appearance)
    else button.classList.add('palm-ui-button--'+(effect.startsWith('underline-')?'text':appearance))
    if(size!=='md')button.classList.add('palm-ui-button--'+size)
    if(icon)button.classList.add('palm-ui-button--icon')
    if(effect==='none')button.removeAttribute('data-effect');else button.dataset.effect=effect
    const content=document.createElement('span');content.className='palm-ui-button__content'
    if(icon||effect.startsWith('underline-')){
      const label=document.createElement('span');label.className=icon?'palm-ui-button__icon':'palm-ui-button__label'
      label.textContent=icon?'＋':'Continue';content.append(label)
    }else content.textContent='Continue'
    button.setAttribute('aria-label','Continue')
    button.replaceChildren(content)
    // Commit the new resting style before producing pointer input.
    getComputedStyle(button).backgroundColor
  },{effect,icon,theme,appearance,size})
  await finish(page)
}
async function snapshot(page,fraction) {
  return page.locator('#control').evaluate((button,fraction)=>{
    const label=button.querySelector('.palm-ui-button__label')
    const flush=()=>{getComputedStyle(button).backgroundColor;getComputedStyle(button,'::before').clipPath;getComputedStyle(button,'::after').opacity;if(label)getComputedStyle(label,'::after').transform}
    flush()
    // Include infinite animations in the census. Only seek finite effects.
    // Otherwise an accidental infinite decorative loop looks like no motion.
    const animations=button.getAnimations({subtree:true})
    const finite=animations.filter(animation=>Number.isFinite(animation.effect?.getComputedTiming().endTime))
    const names=animations.map(animation=>animation instanceof CSSTransition?animation.transitionProperty:animation instanceof CSSAnimation?animation.animationName:'web-animation')
    if(typeof fraction==='number'){
      for(const animation of finite){animation.pause();animation.currentTime=animation.effect.getComputedTiming().endTime*fraction}
      flush()
    }
    const pick=(element,pseudo)=>{const s=getComputedStyle(element,pseudo);return {background:s.backgroundColor,color:s.color,border:s.borderTopColor,shadow:s.boxShadow,transform:s.transform,clip:s.clipPath,opacity:s.opacity,scale:s.scale,content:s.content,display:s.display,origin:s.transformOrigin}}
    const s=getComputedStyle(button),r=button.getBoundingClientRect()
    return {progress:s.getPropertyValue('--palm-ui-effect-progress').trim(),body:pick(button),before:pick(button,'::before'),after:pick(button,'::after'),label:label?pick(label,'::after'):null,animations:names,finite:finite.length,hover:button.matches(':hover'),keyboardFocus:button.matches(':focus-visible'),focus:s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)>=2,rect:{x:r.x,y:r.y,width:r.width,height:r.height},overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}
  },fraction)
}
async function finish(page){
  await page.locator('#control').evaluate(button=>{
    getComputedStyle(button).backgroundColor;getComputedStyle(button,'::before').opacity;getComputedStyle(button,'::after').opacity
    for(const animation of button.getAnimations({subtree:true})){
      if(Number.isFinite(animation.effect?.getComputedTiming().endTime))animation.finish()
    }
  })
}
function signature(state){return [state.body,state.before,state.after,state.label]}
function matrixTranslation(transform){
  if(transform==='none')return [0,0]
  const parts=transform.slice(transform.indexOf('(')+1,-1).split(',').map(Number)
  return parts.length===6?[parts[4],parts[5]]:[parts[12],parts[13]]
}
function assertChange(effect,rest,frame,context){
  const pair=effect.startsWith('fill-')||effect==='radial-fill'?[rest.before.clip,frame.before.clip]
    :effect==='scale-fill'?[rest.before.transform,frame.before.transform]
    :effect==='inset-to-outline'?[rest.before.shadow,frame.before.shadow]
    :effect==='border-wipe-right'?[rest.after.clip,frame.after.clip]
    :effect==='ring-pulse'?[rest.after.opacity,frame.after.opacity]
    :isUnderline(effect)?[rest.label.transform,frame.label.transform]
    :effect==='none'?[rest.body.background,frame.body.background]
    :[rest.body.shadow,frame.body.shadow]
  assert.notEqual(pair[0],pair[1],context+' must change its own visual property')
}
function insetValues(value){
  const match=value.match(/^inset\(([^)]*)\)$/)
  assert.ok(match,'Expected inset clipping: '+value)
  const p=match[1].split(/\s+/).map(parseFloat)
  return p.length===1?[p[0],p[0],p[0],p[0]]:p.length===2?[p[0],p[1],p[0],p[1]]:p.length===3?[p[0],p[1],p[2],p[1]]:p
}
const directions={'fill-up':[100,0,0,0],'fill-down':[0,0,100,0],'fill-left':[0,0,0,100],'fill-right':[0,100,0,0],'fill-center-x':[0,50,0,50],'fill-center-y':[50,0,50,0]}
function assertDirection(effect,rest,frame,context){
  if(!directions[effect])return
  const idle=insetValues(rest.before.clip),end=insetValues(frame.before.clip)
  assert.deepEqual(idle,directions[effect],context+' fill direction')
  assert.deepEqual(end,[0,0,0,0],context+' fully revealed fill')
}
function assertProgress(effect,state,value,context){
  if(effect!=='none')assert.equal(state.progress,String(value),context+' effect progress')
  assert.ok(state.overflow<=1,context+' document overflow')
}

test('every Button and IconButton effect: hover frames, release, re-entry and disable interruption in dark/light themes', {timeout:180000}, async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:720,height:420},reducedMotion:'no-preference'})
  await open(page)
  assert.equal(await page.evaluate(()=>matchMedia('(hover: hover)').matches),true)
  for(const theme of ['midnight','paper']){
    for(const entry of cases){
      const name=theme+' '+(entry.icon?'IconButton ':'Button ')+entry.effect
      await t.test(name,async()=>{
        await configure(page,{...entry,theme})
        const control=page.locator('#control'),rest=await snapshot(page)
        await control.hover()
        const frame=await snapshot(page,.3)
        assertProgress(entry.effect,frame,1,name)
        assert.equal(frame.hover,true,name+' real pointer hover')
        assert.ok(frame.finite>0,name+' must start a finite transition or animation')
        assert.equal(frame.animations.length,frame.finite,name+' no infinite decorative animation')
        assertChange(entry.effect,rest,frame,name)
        await finish(page)
        const end=await snapshot(page)
        assertProgress(entry.effect,end,1,name)
        assertDirection(entry.effect,rest,end,name)
        assert.ok(Math.abs(end.rect.width-rest.rect.width)<.1&&Math.abs(end.rect.height-rest.rect.height)<.1,name+' dimensions')
        if(moving[entry.effect])assert.deepEqual(matrixTranslation(end.body.transform),moving[entry.effect],name+' hover displacement')
        await page.mouse.move(5,5)
        await finish(page)
        const left=await snapshot(page)
        assertProgress(entry.effect,left,0,name)
        assert.deepEqual(signature(left),signature(rest),name+' returns to exact resting CSS')
        for(const attribute of ['disabled','aria-disabled']){
          await control.hover()
          const reentry=await snapshot(page,.25)
          assert.equal(reentry.hover,true,name+' re-entered')
          assertProgress(entry.effect,reentry,1,name+' '+attribute+' positive control')
          assert.ok(reentry.finite>0,name+' '+attribute+' active motion before cancellation')
          assertChange(entry.effect,rest,reentry,name+' '+attribute+' re-entry')
          await control.evaluate((el,attribute)=>el.setAttribute(attribute,attribute==='disabled'?'':'true'),attribute)
          const disabled=await snapshot(page)
          assertProgress(entry.effect,disabled,0,name+' '+attribute)
          assert.equal(disabled.animations.length,0,name+' '+attribute+' cancels motion')
          assert.deepEqual(matrixTranslation(disabled.body.transform),matrixTranslation(rest.body.transform),name+' '+attribute+' cancels displacement')
          await page.mouse.move(5,5)
          await control.evaluate((el,attribute)=>el.removeAttribute(attribute),attribute)
          await finish(page)
        }
        // Real keyboard modality, not a forced CSS pseudo-class.
        await page.locator('#outside').focus()
        await page.keyboard.press('Tab')
        const focused=await snapshot(page,.3)
        assert.equal(await control.evaluate(el=>el===document.activeElement),true)
        assert.equal(focused.keyboardFocus,true,name+' keyboard modality')
        assert.equal(focused.focus,true,name+' visible keyboard focus')
        assertProgress(entry.effect,focused,1,name+' keyboard')
        await finish(page)
        await page.keyboard.press('Tab')
        await finish(page)
      })
    }
  }
})

test('all eight token themes: every effect, tone/variant and size coverage with reduced motion', {timeout:180000}, async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:720,height:420},reducedMotion:'reduce'})
  await open(page)
  for(const [themeIndex,theme] of themes.entries()){
    await t.test(theme,async()=>{
      for(const [index,entry] of cases.entries()){
        const appearance=appearances[(index+themeIndex)%appearances.length]
        const name=theme+' '+entry.effect+' '+appearance
        await configure(page,{...entry,theme,appearance,size:sizes[(index+themeIndex)%sizes.length]})
        const control=page.locator('#control'),rest=await snapshot(page)
        await control.hover()
        const end=await snapshot(page)
        assertProgress(entry.effect,end,1,name)
        assert.equal(end.animations.length,0,name+' reduced hover has no animations')
        assert.deepEqual(matrixTranslation(end.body.transform),[0,0],name+' reduced hover does not move')
        assertDirection(entry.effect,rest,end,name)
        if(entry.icon)assert.ok(Math.abs(end.rect.width-end.rect.height)<.1,name+' square icon button')
        await page.mouse.move(5,5)
        const left=await snapshot(page)
        assertProgress(entry.effect,left,0,name)
        assert.deepEqual(signature(left),signature(rest),name+' reduced motion returns to rest')
      }
    })
  }
})

test('moving effects retain the original hit area on every edge', {timeout:90000}, async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:720,height:420},reducedMotion:'no-preference'})
  await open(page)
  for(const effect of Object.keys(moving))for(const icon of [false,true])for(const size of sizes){
    const name=effect+' '+(icon?'icon':'text')+' '+size
    await configure(page,{effect,icon,size})
    const rest=await snapshot(page),r=rest.rect
    const points=[[r.x+1,r.y+r.height/2],[r.x+r.width-1,r.y+r.height/2],[r.x+r.width/2,r.y+1],[r.x+r.width/2,r.y+r.height-1]]
    for(const point of points){
      await page.mouse.move(5,5);await finish(page)
      await page.mouse.move(...point);await finish(page)
      assertProgress(effect,await snapshot(page),1,name)
      assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.id,point),'control',name+' original edge is clickable')
      const before=await page.evaluate(()=>window.activations)
      await page.mouse.down();await page.mouse.up()
      assert.equal(await page.evaluate(()=>window.activations),before+1,name+' edge activates exactly once')
      await page.locator('#control').evaluate(el=>el.blur())
    }
  }
})

test('touch, forced colors and loading retain native accessibility without sticky hover', {timeout:90000}, async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  await t.test('emulated touch activation and disabled state',async sub=>{
    const touch=await browser.newPage({viewport:{width:390,height:844},...(engine==='firefox'?{}:{isMobile:true}),hasTouch:true,reducedMotion:'reduce'})
    await open(touch)
    // The test uses viewport-space touch coordinates. A mobile layout viewport
    // without the device-width meta can be scaled differently in WebKit.
    const viewport=await touch.evaluate(()=>({width:innerWidth,scale:visualViewport.scale}))
    assert.equal(viewport.width,390,'touch fixture uses the device-width viewport')
    assert.ok(Math.abs(viewport.scale-1)<0.001,'touch fixture is not page-scaled')
    const noHover=await touch.evaluate(()=>!matchMedia('(hover: hover)').matches)
    if(engine==='chromium')assert.equal(noHover,true,'Chromium must emulate non-hover touch')
    if(!noHover){
      sub.skip(engine+' does not expose a non-hover touch context in this runner')
      return
    }
    for(const entry of cases){
      await configure(touch,{...entry,theme:'paper'})
      const button=touch.locator('#control'),r=await button.boundingBox()
      const before=await touch.evaluate(()=>window.activations)
      assert.equal(await touch.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.id,[r.x+r.width/2,r.y+r.height/2]),'control',entry.effect+' touch target')
      await touch.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
      assert.equal(await touch.evaluate(()=>window.activations),before+1,entry.effect+' touch activation')
      // Touch focus is not keyboard focus. Explicit blur also verifies that no
      // emulated :hover remains active on a non-hover device.
      await button.evaluate(el=>el.blur())
      assertProgress(entry.effect,await snapshot(touch),0,entry.effect+' no sticky hover')
      await button.evaluate(el=>el.disabled=true)
      await touch.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
      assert.equal(await touch.evaluate(()=>window.activations),before+1,entry.effect+' disabled touch')
    }
  })
  await t.test('forced-colors keyboard focus and reduced motion',async sub=>{
    const page=await browser.newPage({viewport:{width:720,height:420},forcedColors:'active',reducedMotion:'reduce'})
    await open(page)
    const forcedActive=await page.evaluate(()=>matchMedia('(forced-colors: active)').matches)
    if(engine==='chromium')assert.equal(forcedActive,true,'Chromium must emulate forced colors')
    if(!forcedActive){
      sub.skip(engine+' does not expose forced-colors emulation in this runner')
      return
    }
    for(const effect of effects){
      await configure(page,{effect,icon:false})
      await page.locator('#outside').focus();await page.keyboard.press('Tab')
      const state=await snapshot(page)
      assert.equal(state.keyboardFocus,true,effect+' forced-color keyboard modality')
      assert.equal(state.focus,true,effect+' forced-color focus')
      assert.equal(state.animations.length,0,effect+' forced-color reduced motion')
    }
  })
  await t.test('disabled busy loader retains animation unless reduced motion',async()=>{
    const page=await browser.newPage({viewport:{width:720,height:420},reducedMotion:'no-preference'})
    await open(page)
    await configure(page,{effect:'scale-fill',icon:false})
    await page.locator('#control').evaluate(el=>{
      el.disabled=true;el.setAttribute('aria-busy','true')
      const loader=document.createElement('span');loader.className='palm-ui-button__loader';el.append(loader)
    })
    const loader=page.locator('#control .palm-ui-button__loader')
    assert.equal(await loader.evaluate(el=>getComputedStyle(el).animationName),'palm-ui-spin')
    assert.equal(await loader.evaluate(el=>el.getAnimations().some(animation=>animation instanceof CSSAnimation&&animation.animationName==='palm-ui-spin'&&animation.effect.getComputedTiming().endTime===Infinity)),true)
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await loader.evaluate(el=>getComputedStyle(el).animationName),'none')
    assert.equal(await loader.evaluate(el=>el.getAnimations().length),0)
  })
})

test('shared base styles are opt-in and do not reset caller-owned native elements',{timeout:30000},async t=>{
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const page=await browser.newPage()
  await page.setContent('<!doctype html><meta charset="utf-8"><style>'+tokens+'</style><style id="palm-styles"></style><section id="outside"><h2>Outside</h2><p>Text</p><button>Button</button><input value="Input"><div>Box</div></section><section id="inside" class="palm-ui"><h2>Inside</h2><p>Text</p><button>Button</button><input value="Input"><div>Box</div></section>')
  const read=()=>page.evaluate(()=>{
    const properties=['boxSizing','fontFamily','fontSize','lineHeight','marginBlockStart','marginBlockEnd','paddingInlineStart','backgroundColor','color']
    const sample=selector=>[document.querySelector(selector),...document.querySelectorAll(selector+' > *')].map(node=>{
      const s=getComputedStyle(node)
      return properties.map(key=>s[key])
    })
    return {outside:sample('#outside'),inside:sample('#inside'),body:properties.map(key=>getComputedStyle(document.body)[key])}
  })
  const before=await read()
  await page.evaluate(css=>{document.getElementById('palm-styles').textContent=css},styles)
  const after=await read()
  assert.deepEqual(after.outside,before.outside)
  assert.deepEqual(after.body,before.body)
  assert.notDeepEqual(after.inside,before.inside)
  assert.ok(after.inside.every(row=>row[0]==='border-box'))
})
