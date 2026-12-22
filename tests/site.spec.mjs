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
