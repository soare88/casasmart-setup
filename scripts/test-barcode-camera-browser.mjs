import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

export async function testBarcodeCamera(origin, authCookies) {
  const browser = await chromium.launch({
    executablePath: process.env.CASASMART_CHROME_PATH || undefined,
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  try {
    const context = await browser.newContext({ permissions: ['camera'] })
    await context.addCookies(authCookies.split('; ').map(cookie => {
      const separator = cookie.indexOf('=')
      return { name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: origin }
    }))
    const page = await context.newPage()
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices
      const original = devices.getUserMedia.bind(devices)
      let fallbackStreams = 0
      Object.defineProperty(window, '__cameraFallbackStreams', { get: () => fallbackStreams })
      Object.defineProperty(devices, 'getUserMedia', {
        configurable: true,
        value: (constraints) => {
          const video = constraints && typeof constraints === 'object' ? constraints.video : undefined
          if (video && typeof video === 'object' && 'facingMode' in video) {
            return Promise.reject(new DOMException('Preferred camera unavailable', 'OverconstrainedError'))
          }
          fallbackStreams += 1
          return original(constraints)
        },
      })
    })
    await page.goto(origin + '/')
    await page.getByRole('button', { name: /Inventar/ }).first().click()
    await page.getByRole('button', { name: 'Adaugă produs' }).click()
    await page.getByRole('button', { name: 'Scanează', exact: true }).click()
    await page.getByRole('button', { name: 'Scanează video în browser' }).click()
    await page.getByText('Ține codul în cadru până este recunoscut.').waitFor({ timeout: 10000 })
    const video = page.locator('.scanner-video')
    await video.waitFor({ state: 'visible' })
    const cameraStateHandle = await page.waitForFunction(() => {
      const video = document.querySelector('.scanner-video')
      if (!(video instanceof HTMLVideoElement) || video.videoWidth < 1 || video.videoHeight < 1
        || video.currentTime <= 0 || !(video.srcObject instanceof MediaStream)) return false
      const tracks = video.srcObject.getVideoTracks().map(track => track.readyState)
      if (!tracks.includes('live')) return false
      return { width: video.videoWidth, height: video.videoHeight, currentTime: video.currentTime, tracks }
    }, null, { timeout: 10000 })
    const cameraState = await cameraStateHandle.jsonValue()
    assert.ok(cameraState.width > 0 && cameraState.height > 0, JSON.stringify(cameraState))
    assert.ok(cameraState.tracks.includes('live'), JSON.stringify(cameraState))
    await page.waitForFunction(() => {
      const video = document.querySelector('.scanner-video')
      return video instanceof HTMLVideoElement && video.currentTime > 0
    }, null, { timeout: 10000 })
    assert.equal(await page.evaluate(() => window.__cameraFallbackStreams), 1, 'a rejected preferred camera should fall back to a general video stream')
    await page.getByRole('button', { name: 'Închide scanarea' }).click()
    console.log('Barcode camera browser test passed with a synthetic camera stream.')
  } finally {
    await browser.close()
  }
}
