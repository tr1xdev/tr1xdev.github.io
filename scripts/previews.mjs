// Generate the README and social previews from the production UI. This script
// is opt-in: the regular build does not download or run a browser.
import { mkdir, copyFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

await mkdir('docs', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4192, strictPort: true } })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:4192/')
  await page.mouse.move(0, 0)
  const capture = async (path, width, height) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, (image) => image.decode()))
    })
    await page.screenshot({ path })
  }
  await capture('docs/preview-desktop.png', 1440, 1350)
  await capture('docs/preview-mobile.png', 390, 1190)
  await page.setViewportSize({ width: 1200, height: 832 })
  await page.getByRole('button', { name: 'Explore map' }).click()
  await page.locator('dialog[open]').waitFor()
  await page.mouse.move(0, 0)
  await page.evaluate(() => document.activeElement?.blur())
  await capture('docs/preview-map.png', 1200, 832)
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })

  // Retain the actual wordmark and map rather than drawing a second imitation.
  await page.addStyleTag({ content: `
    html { scrollbar-gutter: auto; }
    .masthead, .hero-copy > div, .availability, .section, footer, .plot-caption, .map-label, .map-pin { display:none; }
    .hero { width: 1080px; height: 630px; padding: 0; gap: 0; }
    #wordmark { font-size: 125px; margin-top: 0; }
    .role { font-size: 28px; }
    .intro { font: 18px var(--font-mono); color: var(--color-hot); }
  ` })
  await page.locator('.intro').evaluate((el) => { el.textContent = 'Go / Rust / C++' })
  await capture('public/og.png', 1200, 630)
  await copyFile('public/og.png', 'dist/og.png')
} finally {
  await browser.close()
  server.httpServer.close()
}
