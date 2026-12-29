export async function crop(page, selector, index = 0) {
  const png = await page.locator(selector).nth(index).screenshot({ scale: 'css', animations: 'disabled' })
  const { rgba, width } = await page.evaluate(async data => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const raw = context.getImageData(0, 0, image.width, image.height).data
    // Transfer one byte string instead of serializing a separate array for every pixel.
    const chunks = []
    for (let i = 0; i < raw.length; i += 8192) chunks.push(String.fromCharCode(...raw.subarray(i, i + 8192)))
    return { rgba: btoa(chunks.join('')), width: canvas.width }
  }, png.toString('base64'))
  const raw = Buffer.from(rgba, 'base64')
  const pixels = []
  for (let i = 0; i < raw.length; i += 4) pixels.push([raw[i], raw[i + 1], raw[i + 2]])
  return { pixels, width }
}

function luminance(rgb) {
  return rgb.reduce((sum, byte, i) => {
    const c = byte / 255
    return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  }, 0)
}

export function contrast(first, second) {
  const a = luminance(first) + 0.05, b = luminance(second) + 0.05
  return Math.max(a, b) / Math.min(a, b)
}
