import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

async function checkA11y(page) {
  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(report.violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)])).toEqual([])
}

// A partial hydration failure should not pass just because SSR produced a title.
const errors = new WeakMap()
test.beforeEach(async ({ page }) => {
  const log = []
  errors.set(page, log)
  page.on('pageerror', (error) => log.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('React')) log.push(message.text())
  })
})
test.afterEach(async ({ page }) => { expect(errors.get(page)).toEqual([]) })

test('the static document works without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'tr1xdev' })).toBeVisible()
  await expect(page.locator('#floe-name a')).toHaveAttribute('href', 'https://github.com/floe-app/desktop')
  await expect(page.locator('#aero-name a')).toHaveAttribute('href', 'https://github.com/tr1xdev/aerogram-messenger')
  await expect(page.locator('#contact a').first()).toHaveAttribute('href', /^https:|^mailto:/)
  await expect(page.locator('.terrain img')).toHaveJSProperty('complete', true)
  expect(await page.locator('.terrain img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
  await context.close()
})

test('map controls, keyboard support and browser history agree', async ({ page }) => {
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Explore map' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Source Relief' })
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/#map\/floe\/1$/)
  await expect(dialog.locator('.file-count')).toHaveText('55 / 230 commits')
  await expect(dialog.locator('.related-file').first()).toContainText('crates/floe-ui/src/design.rs')
  await expect(dialog.locator('.related-file b').first()).toHaveText('32')
  await expect(dialog.getByText(/Open file at/)).toHaveAttribute('href', /^https:\/\/github.com\/floe-app\/desktop\/blob\/[a-f0-9]{40}\/crates\/floe-ui\/src\/lib.rs$/)
  await dialog.getByRole('button', { name: 'Next file' }).click()
  await expect(page).toHaveURL(/#map\/floe\/2$/)
  await expect(dialog.locator('.file-count')).toHaveText('36 / 230 commits')
  await dialog.getByRole('slider').press('Home')
  await expect(dialog.getByRole('slider')).toHaveValue('0')
  await dialog.getByRole('slider').press('End')
  await expect(dialog.getByRole('slider')).toHaveValue('23')
  await dialog.getByRole('button', { name: 'Aerogram' }).click()
  await expect(dialog.locator('.file-count')).toHaveText('47 / 706 commits')
  await dialog.getByRole('combobox').selectOption('3')
  await expect(page).toHaveURL(/#map\/aero\/4$/)
  await expect(dialog.locator('.file-select span')).toContainText('chat_svc/service.go')
  await checkA11y(page)
  await page.goBack()
  await expect(dialog).not.toBeVisible()
  await expect(trigger).toBeFocused()
  await page.goForward()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
})

test('a direct map link closes in place, invalid fragments never blank the site', async ({ page }) => {
  await page.goto('/#map/floe/2')
  await expect(page.locator('.file-select span')).toHaveText('crates/floe-ui/src/design.rs')
  await page.getByRole('button', { name: 'Close map' }).click()
  await expect(page).toHaveURL(/\/$/)
  for (const hash of ['#%', '#%E0%A4%A', '#map/floe/99', '#map/constructor/1']) {
    await page.goto(`/${hash}`)
    await page.reload()
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator('dialog')).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Show Aerogram map' }).click()
  await expect(page.locator('.plot-name')).toContainText('706 commits')
})

test('the command palette scrolls the active item and can open a report', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox')
  await expect(input).toBeFocused()
  await page.keyboard.press('ArrowUp')
  const selected = page.getByRole('option', { selected: true })
  await expect(selected).toContainText('Print')
  await expect(selected).toBeInViewport({ ratio: 0.98 })
  await checkA11y(page)
  await input.fill('aerogram history')
  await input.press('Enter')
  await expect(page).toHaveURL(/#map\/aero\/1$/)
  await expect(page.getByRole('dialog', { name: 'Source Relief' })).toBeVisible()
})

test('no live API dependency, no partial language totals, organization included', async ({ page }) => {
  const requests = []
  let fail = true
  await page.route('https://api.github.com/**', (route) => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    if (fail && path.includes('floe-app')) return route.fulfill({ status: 403 })
    return route.fulfill({ json: { Rust: 10 } })
  })
  await page.goto('/')
  await page.locator('#github summary').click()
  const rows = page.locator('#github ul')
  const snapshot = await rows.innerText()
  expect(snapshot).toContain('Rust')
  expect(requests).toHaveLength(0)
  await page.getByText('Refresh from GitHub').click()
  await expect(page.locator('#github [role=status]')).toContainText('Offline or rate limited')
  expect(await rows.innerText()).toBe(snapshot)
  expect(requests).toContain('/repos/floe-app/desktop/languages')
  fail = false
  await page.getByText('Refresh from GitHub').click()
  await expect(rows).toHaveText('Rust 100.0%')
})

test('desktop, narrow screens, reduced motion and mobile navigation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await checkA11y(page)
  for (const width of [1440, 1024, 781, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('.plot-action')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation').getByText('Work').click()
  await expect(page).toHaveURL(/#work$/)
  await expect(page.getByRole('navigation')).not.toBeVisible()
  await expect(page.locator('#work-title')).toBeInViewport()
  await page.locator('.decision summary').first().click()
  await expect(page.getByText('See the spring model')).toBeVisible()
  await checkA11y(page)
  await page.getByRole('button', { name: 'Git map for Floe' }).click()
  await expect(page.locator('dialog')).toBeVisible()
  expect(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#work$/)
})

test('a sample follows the slider, links only real edits and survives sharing', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#map/floe/1')
  const slider = page.getByRole('slider')
  const marker = page.locator('dialog .map-pin')
  const start = await marker.boundingBox()
  await expect(slider).toHaveValue('12')
  const change = page.getByRole('link', { name: /View change/ })
  await expect(change).toHaveAttribute('href', 'https://github.com/floe-app/desktop/commit/aa5fad630ef1e1113b6c84bf84a82284ad7eb0db')
  await slider.press('Home')
  await expect(page).toHaveURL(/#map\/floe\/1\/1$/)
  await expect(change).toHaveCount(0)
  await expect(page.getByText('No edits in this group')).toBeVisible()
  expect((await marker.boundingBox()).x).toBeLessThan(start.x)
  await page.getByRole('button', { name: 'Review hints' }).click()
  await expect(page.locator('.related-file b').first()).toHaveText('26 / 50')
  await expect(page.locator('.evidence').first()).toHaveAttribute('href', 'https://github.com/floe-app/desktop/commit/dab8c248d3b0e936cbc8a52d853db6d325cbd0df')
  await expect(page).toHaveURL(/#map\/floe\/1\/1\/review$/)
  await page.getByRole('button', { name: 'Copy link to map' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())
  await page.reload()
  await expect(slider).toHaveValue('0')
  await expect(page.getByRole('button', { name: 'Review hints' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Jump to peak' }).click()
  await expect(slider).toHaveValue('12')
  await page.getByRole('button', { name: 'Inspect crates/floe-ui/src/design.rs' }).click()
  await expect(page).toHaveURL(/#map\/floe\/2\/review$/)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
})

test('the exact matrix reaches every sample without aiming at a ridge', async ({ page }) => {
  await page.goto('/#map/floe/1')
  await page.getByRole('button', { name: 'Show grid' }).click()
  const grid = page.getByRole('grid')
  await expect(grid.getByRole('gridcell')).toHaveCount(16 * 24)
  await grid.press('ArrowDown')
  await grid.press('End')
  await expect(page).toHaveURL(/#map\/floe\/2\/24$/)
  await expect(page.getByRole('slider')).toHaveValue('23')
  await expect(grid).toHaveAttribute('aria-activedescendant', 'sample-1-23')
  await grid.locator('#sample-15-0').click()
  await expect(page).toHaveURL(/#map\/floe\/16\/1$/)
  await page.getByRole('button', { name: 'Aerogram', exact: true }).click()
  await page.getByRole('button', { name: 'Review hints' }).click()
  await grid.locator('#sample-11-5').click()
  await expect(page.getByText(/No pair meets this threshold/)).toBeVisible()
  await expect(page.locator('.evidence')).toHaveCount(0)
  await page.getByRole('combobox').selectOption('3')
  await checkA11y(page)
  await page.getByRole('button', { name: 'Show terrain' }).click()
  await expect(page.locator('dialog .terrain')).toBeVisible()
  for (const hash of ['#map/floe/1/25', '#map/aero/0/review', '#map/aero/2/0', '#map/floe/1/12/bad']) {
    await page.goto(`/${hash}`)
    await expect(page.locator('dialog')).toHaveCount(0)
  }
})

test('touch layouts keep the chart, evidence and clipboard fallback reachable', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }) })
  await page.setViewportSize({ width: 320, height: 622 })
  await page.goto('/#map/aero/4/review')
  const dialog = page.locator('dialog')
  await page.getByRole('button', { name: 'Copy link to map' }).click()
  const fallback = page.getByLabel('Select and copy map link')
  await expect(fallback).toHaveValue(page.url())
  await expect(fallback).toBeFocused()
  await fallback.press('Tab')
  await page.getByRole('button', { name: 'Show grid' }).click()
  for (const width of [320, 375, 390, 768, 880, 960]) {
    await page.setViewportSize({ width, height: 650 })
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await page.setViewportSize({ width: 320, height: 600 })
  await page.locator('.evidence').first().scrollIntoViewIfNeeded()
  await expect(page.getByRole('button', { name: 'Close map' })).toBeInViewport()
})

test('the portfolio tells the same export story as the native report', async ({ page }) => {
  await page.goto('/#relief')
  const story = page.locator('#relief')
  await expect(story.getByRole('heading', { name: 'Source Relief' })).toBeInViewport()
  await expect(story).toContainText('Of the 26 commits that touched either file, 15 changed both')
  const example = await story.getByRole('link', { name: 'See a shared change' }).getAttribute('href')
  await story.getByRole('button', { name: 'Inspect this pair' }).click()
  await expect(page).toHaveURL(/#map\/floe\/11\/review$/)
  await expect(page.locator('.file-select span')).toContainText('export/render.rs')
  await expect(page.locator('.related-file').first()).toContainText('export/tests.rs')
  await expect(page.locator('.related-file b').first()).toHaveText('15 / 26')
  await expect(page.locator('.evidence').first()).toHaveAttribute('href', example)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#relief$/)
  await expect(story.getByRole('button', { name: 'Inspect this pair' })).toBeFocused()
})

test('a tap on the poster opens that point, not a stale mouse preview', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, hasTouch: true, reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
  try {
    await page.goto('/')
    const plot = page.locator('.plot-button')
    const frame = await plot.boundingBox()
    // The first row's nineteenth sample is on the right-hand summit.
    await plot.tap({ position: { x: frame.width * 2198 / 4000, y: frame.height * 244 / 2480 } })
    await expect(page).toHaveURL(/#map\/floe\/1\/19$/)
    await expect(page.getByRole('slider')).toHaveValue('18')
    await page.getByRole('button', { name: 'Close map' }).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    await page.close()
  }
})

test('mobile navigation, evidence and SVG survive without JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
  try {
    await page.goto('/')
    await page.getByRole('navigation').getByText('Source Relief').click()
    await expect(page).toHaveURL(/#relief$/)
    await expect(page.locator('#relief h3')).toBeInViewport()
    await expect(page.locator('#relief .overlap')).toContainText('15 changed both')
    await expect(page.locator('.plot-static')).toHaveAttribute('href', /floe-.*\.svg$/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally {
    await page.close()
  }
})
