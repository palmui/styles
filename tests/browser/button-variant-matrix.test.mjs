import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { launchBrowser } from './browser-engine.mjs'
import { themes, shared, effects, appearances, sizes, isUnderline } from './button-cases.mjs'

const require = createRequire(import.meta.url)
const tokens = readFileSync(process.env.PALM_TOKENS_CSS || require.resolve('@palmui/tokens/palm.css'), 'utf8')
const styles = readFileSync(new URL('../../dist/index.css', import.meta.url), 'utf8')
const tones = ['white','accent','green','yellow','red','blue']
const combinations = [
  ...[...appearances,'text'].flatMap(appearance => effects
    .filter(effect => !isUnderline(effect) || appearance === 'text')
    .map(effect => ({ appearance, effect, icon: false }))),
  ...appearances.flatMap(appearance => shared.map(effect => ({ appearance, effect, icon: true }))),
].map((entry,index) => ({...entry,size:sizes[index%sizes.length]}))

// All supported appearance/effect combinations, not a diagonal sample.
// Check settled endpoints and both possible underlying colors of a moving
// fill: clipped/partly opaque layers must not compromise the foreground.
test('every supported Button and IconButton effect preserves variant identity and text contrast in every theme', {timeout:420000}, async t=>{
  assert.deepEqual(themes,['midnight','graphite','ember','slate','carbon','smoke','porcelain','paper'])
  assert.deepEqual(appearances,['primary','secondary','outline','ghost','danger','white','accent','green','yellow','red','blue'])
  assert.equal(combinations.length,406)
  assert.equal(new Set(combinations.map(({appearance,effect,icon})=>[appearance,effect,icon].join('|'))).size,406)
  const browser=await launchBrowser()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1280,height:850},reducedMotion:'reduce'})
  await page.setContent('<!doctype html><meta charset="utf-8"><style>'+tokens+'\n'+styles+'\nhtml,body{margin:0;}body{min-height:100vh;}.test-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:16px;padding:24px;align-items:center;justify-items:center;}</style><main class="palm-ui test-grid" id="grid"></main>')
  let checked=0
  let minimum=Infinity
  let minimumCase=''
  for(const theme of themes){
    await t.test(theme,async()=>{
      await page.evaluate(theme=>{document.documentElement.dataset.palmTheme=theme},theme)
      for(let offset=0;offset<combinations.length;offset+=64){
        const batch=combinations.slice(offset,offset+64)
        await page.mouse.move(1,1)
        const resting=await page.evaluate(({batch,tones})=>{
          const root=document.querySelector('#grid')
          root.replaceChildren(...batch.map(({appearance,effect,icon,size},index)=>{
            const button=document.createElement('button');button.type='button';button.id='case-'+index
            button.className='palm-ui-button'
            if(tones.includes(appearance))button.classList.add('palm-ui-button--tone','palm-ui-tone--'+appearance)
            else button.classList.add('palm-ui-button--'+appearance)
            if(size!=='md')button.classList.add('palm-ui-button--'+size)
            if(icon)button.classList.add('palm-ui-button--icon')
            if(effect!=='none')button.dataset.effect=effect
            const content=document.createElement('span');content.className='palm-ui-button__content'
            if(icon||effect.startsWith('underline-')){
              const span=document.createElement('span');span.className=icon?'palm-ui-button__icon':'palm-ui-button__label'
              span.textContent=icon?'＋':'Continue';content.append(span)
            }else content.textContent='Continue'
            button.setAttribute('aria-label','Continue');button.append(content)
            return button
          }))
          const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
          const rgba=value=>{
            // Canvas silently ignores unsupported color assignments. A
            // transparent default can make two invalid colors compare equal.
            ctx.fillStyle='#010203';ctx.fillStyle=value;const first=ctx.fillStyle
            ctx.fillStyle='#040506';ctx.fillStyle=value;const second=ctx.fillStyle
            if(!value||first!==second)throw Error('Unresolved color: '+value)
            ctx.clearRect(0,0,1,1);ctx.fillRect(0,0,1,1)
            return Array.from(ctx.getImageData(0,0,1,1).data)
          }
          const over=(top,bottom,opacity=1)=>{
            const alpha=top[3]/255*opacity
            return top.slice(0,3).map((value,index)=>value*alpha+bottom[index]*(1-alpha)).concat(255)
          }
          const luminance=color=>color.slice(0,3).map(value=>{const s=value/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4}).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0)
          const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
          const equal=(a,b)=>a.every((value,index)=>Math.abs(value-b[index])<=1)
          // The same button may appear on the page, preview or a card.
          const surfaces=['--palm-color-bg-canvas','--palm-color-bg-preview','--palm-color-bg-surface']
          window.inspectVariant=(index,hover)=>{
            const entry=batch[index],button=document.querySelector('#case-'+index)
            const css=getComputedStyle(button),before=getComputedStyle(button,'::before'),after=getComputedStyle(button,'::after')
            const token=name=>rgba(css.getPropertyValue(name).trim())
            const tone=tones.includes(entry.appearance)
            const appearance=entry.appearance
            const expectedForeground=token(tone?'--palm-tone-on':appearance==='primary'?'--palm-button-primary-foreground':appearance==='secondary'?'--palm-button-secondary-foreground':appearance==='danger'?'--palm-button-danger-foreground':appearance==='text'?'--palm-color-accent-text':appearance==='ghost'&&!hover?'--palm-button-ghost-foreground':'--palm-color-text-primary')
            const expectedBackground=tone?token('--palm-tone-fill'):appearance==='primary'?token('--palm-button-primary-background'):appearance==='secondary'?token('--palm-button-secondary-background'):appearance==='danger'?token('--palm-button-danger-background'):[0,0,0,0]
            const expectedBorder=appearance==='secondary'?token('--palm-button-secondary-border'):appearance==='outline'?token('--palm-button-outline-border'):[0,0,0,0]
            const content=button.querySelector('.palm-ui-button__icon,.palm-ui-button__label')??button.querySelector('.palm-ui-button__content')
            const foreground=rgba(getComputedStyle(content).color),background=rgba(css.backgroundColor),border=rgba(css.borderTopColor)
            const contrastValues=[]
            const layer=entry.effect.startsWith('fill-')||['scale-fill','radial-fill'].includes(entry.effect)
            for(const surface of surfaces){
              const parent=token(surface),base=over(background,parent)
              if(parent[3]!==255)throw Error('Contrast surface must be opaque: '+surface)
              const textContrast=backdrop=>contrast(over(foreground,backdrop),backdrop)
              contrastValues.push(textContrast(base))
              if(layer&&before.content!=='none'){
                // Test the fully opaque layer as well as the actual settled
                // opacity, since a clipping edge can cross the text.
                const overlay=rgba(before.backgroundColor)
                if(hover){
                  contrastValues.push(textContrast(over(overlay,base,Number(before.opacity))))
                  contrastValues.push(textContrast(over(overlay,base)))
                }
              }
              if(entry.effect==='inset-to-outline'&&(tone||['primary','secondary','danger'].includes(appearance))){
                // The receding inset surface and its destination are both
                // behind the unchanged semantic foreground.
                contrastValues.push(textContrast(over(expectedBackground,parent)))
              }
            }
            const rect=button.getBoundingClientRect()
            return {x:rect.x+rect.width/2,y:rect.y+rect.height/2,width:rect.width,height:rect.height,
              foreground:equal(foreground,expectedForeground)&&equal(rgba(css.color),expectedForeground),background:equal(background,expectedBackground),
              border:equal(border,expectedBorder),borderWidth:css.borderTopWidth,
              contrast:Math.min(...contrastValues),hover:button.matches(':hover'),
              progress:css.getPropertyValue('--palm-ui-effect-progress').trim(),
              outlineMatches:equal(rgba(after.borderTopColor),foreground),
              insetRestTransparent:Number(before.opacity)===0,
              decoration:css.textDecorationLine,visible:rect.width>0&&rect.height>0&&css.visibility==='visible'&&Number(css.opacity)===1&&Number(getComputedStyle(content).opacity)===1,
              edge:tone&&entry.effect!=='none'?equal(token('--palm-ui-effect-edge'),token(appearance==='white'?'--palm-color-text-primary':'--palm-tone-text')):true,
              motion:button.getAnimations({subtree:true}).length}
          }
          return batch.map((_,index)=>window.inspectVariant(index,false))
        },{batch,tones})
        for(const [index,entry] of batch.entries()){
          const label=theme+' '+(entry.icon?'IconButton ':'Button ')+entry.appearance+' '+entry.effect
          const rest=resting[index]
          assert.ok(rest.visible,label+' visible content')
          assert.equal(rest.hover,false,label+' genuine resting state')
          assert.ok(rest.foreground,label+' resting semantic foreground')
          assert.ok(rest.background,label+' resting semantic background')
          assert.ok(rest.border,label+' resting semantic border')
          assert.ok(rest.edge,label+' tone-aware effect color')
          assert.ok(rest.contrast>=4.5,label+' resting text contrast '+rest.contrast)
          if(entry.effect==='inset-to-outline'&&['ghost','outline','text'].includes(entry.appearance))assert.ok(rest.insetRestTransparent,label+' no resting tint')
          if(entry.icon)assert.ok(Math.abs(rest.width-rest.height)<.1,label+' square icon button')
          await page.mouse.move(rest.x,rest.y)
          const hover=await page.evaluate(index=>window.inspectVariant(index,true),index)
          assert.ok(hover.hover,label+' real pointer hover')
          assert.ok(hover.visible,label+' visible hovered content')
          assert.ok(hover.foreground,label+' hover semantic foreground')
          assert.ok(hover.border,label+' preserves base border')
          assert.ok(hover.edge,label+' hover tone-aware effect color')
          assert.equal(hover.borderWidth,rest.borderWidth,label+' stable border width')
          assert.equal(hover.motion,0,label+' reduced motion')
          assert.ok(hover.contrast>=4.5,label+' hover text contrast '+hover.contrast)
          assert.ok(Math.abs(hover.width-rest.width)<.1&&Math.abs(hover.height-rest.height)<.1,label+' stable size')
          if(entry.effect!=='none')assert.equal(hover.progress,'1',label+' effect responds')
          if(entry.effect==='inset-to-outline'){
            assert.ok(hover.outlineMatches,label+' contour uses semantic foreground')
            if(['ghost','outline','text'].includes(entry.appearance))assert.ok(hover.background,label+' remains transparent under contour')
          }
          if(entry.appearance==='text'&&entry.effect==='none')assert.equal(hover.decoration,'underline',label+' basic text hover')
          checked++
          const low=Math.min(rest.contrast,hover.contrast)
          if(low<minimum){minimum=low;minimumCase=label}
        }
      }
    })
  }
  assert.equal(checked,combinations.length*themes.length)
  console.log('BUTTON_VARIANT_MATRIX '+JSON.stringify({themes:themes.length,combinationsPerTheme:combinations.length,checked,minimumContrast:minimum,minimumCase}))
})
