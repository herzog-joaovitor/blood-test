import { expect, test } from '@playwright/test'

test('a race ends with identical answers, and one filter drives both dashboards', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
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
    await page.goto('/')
    await page.getByRole('link', { name: `${version} version` }).click()
    await page.getByLabel('Orders in the file').selectOption('250000')
    await page.getByRole('button', { name: 'Open the file' }).click()
    await expect(page.getByRole('status')).toContainText('Opened 250,000 orders')
    await page.getByLabel('Customer').fill('nobody at all')
    await expect(page.getByText('No orders match')).toBeVisible()
  })

test('nothing is wider than the screen', async ({ page }) => {
  for (const path of ['/', '/blood/']) {
    await page.goto(path)
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(extra).toBeLessThanOrEqual(0)
  }
})
