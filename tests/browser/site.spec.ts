import { expect, test } from '@playwright/test'

test('a visitor follows a bug, adds libraries and picks another', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const track = (name: string) => page.locator('.track').filter({ hasText: name })
  await expect(track('Blood')).toContainText('random values and timing')
  await expect(track('Rust')).toContainText('customers get it')

  await page.getByRole('radio', { name: 'With popular libraries' }).check()
  await expect(track('Rust')).toContainText('random values and timing')
  await expect(page.locator('tfoot')).toContainText('12 of 13')

  await page.getByRole('button', { name: 'Next bug' }).click()
  await expect(page.getByRole('combobox', { name: 'Bug' })).toHaveValue('two-cores')
  await expect(track('Blood')).toContainText('customers get it')

  await page.getByRole('button', { name: 'A payment session stays open' }).click()
  await expect(page.getByRole('combobox', { name: 'Bug' })).toHaveValue('open-session')
  await track('Blood').getByText('What it says').click()
  await expect(track('Blood').locator('pre')).toContainText('linear_not_consumed')

  await page.getByRole('link', { name: 'Race them on your device' }).click()
  await expect(page.getByRole('button', { name: 'Start the race' })).toBeVisible()
  expect(errors).toEqual([])
})

test('a race ends with identical answers, and one filter drives both dashboards', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/speed/')
  await page.getByLabel('Orders in the file').selectOption('250000')
  await page.getByRole('button', { name: 'Start the race' }).click()
  const status = page.getByRole('status')
  await expect(status).toContainText('Their answers are identical')

  const panels = ['Standard version', 'Blood version'].map((name) =>
    page.getByRole('region', { name }),
  )
  for (const panel of panels) await expect(panel.getByText('250,000')).toBeVisible()

  await page.getByLabel('State').selectOption({ label: 'ES' })
  await page.getByLabel('Customer').pressSequentially('conceição')
  await expect(status).toContainText('Filtered in')
  for (const panel of panels) await expect(panel.getByText('250,000')).toBeHidden()
  const text = async (i: number) => (await panels[i]!.innerText()).split('\n').slice(1)
  expect(await text(0)).toEqual(await text(1))

  await page.getByRole('button', { name: 'Race again' }).click()
  await expect(status).toContainText('Their answers are identical')
  expect(errors).toEqual([])
})

for (const version of ['Standard', 'Blood'])
  test(`the ${version} version works on its own`, async ({ page }) => {
    await page.goto('/speed/')
    await page.getByRole('link', { name: `${version} version` }).click()
    await page.getByLabel('Orders in the file').selectOption('250000')
    await page.getByRole('button', { name: 'Open the file' }).click()
    await expect(page.getByRole('status')).toContainText('Opened 250,000 orders')
    await page.getByLabel('Customer').fill('nobody at all')
    await expect(page.getByText('No orders match')).toBeVisible()
    await page.getByRole('link', { name: 'Race the two versions' }).click()
    await expect(page.getByRole('button', { name: 'Start the race' })).toBeVisible()
  })

test('nothing is wider than the screen', async ({ page }) => {
  for (const path of ['/', '/speed/', '/blood/']) {
    await page.goto(path)
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(extra).toBeLessThanOrEqual(0)
  }
})
