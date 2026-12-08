export const themes = ['midnight','graphite','ember','slate','carbon','smoke','porcelain','paper']
export const shared = ['none','scale-fill','inset-to-outline','fill-up','fill-down','fill-left','fill-right','fill-x','fill-y','soft-shadow-lift','glow','border-draw','shadow-pulse','hard-shadow-lift','shadow-press','shadow-slide','ring-pulse']
export const effects = [...shared,'radial-fill','underline-left','underline-right','underline-center']
export const cases = [...effects.map(effect=>({effect,icon:false})),...shared.map(effect=>({effect,icon:true}))]
export const appearances = ['primary','secondary','outline','ghost','danger','white','accent','green','yellow','red','blue']
export const sizes = ['sm','md','lg']
export const isUnderline = effect => effect.startsWith('underline-')
