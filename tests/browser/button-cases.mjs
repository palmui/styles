export const themes = ['midnight','graphite','ember','slate','carbon','smoke','porcelain','paper']
export const shared = ['none','bloom','volt','fill-up','fill-down','fill-left','fill-right','fill-x','fill-y','shadow-grow','glow','border-draw','pulse','hard-shadow','brutalist','shadow-slide','ring-pulse']
export const effects = [...shared,'phenomenon','underline-left','underline-right','underline-center']
export const cases = [...effects.map(effect=>({effect,icon:false})),...shared.map(effect=>({effect,icon:true}))]
export const appearances = ['primary','secondary','outline','ghost','danger','white','accent','green','yellow','red','blue']
export const sizes = ['sm','md','lg']
export const isUnderline = effect => effect.startsWith('underline-')
