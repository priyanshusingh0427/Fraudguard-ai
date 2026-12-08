import { expect, test } from '@playwright/test'

test('overview loads real dashboard data', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/total transactions/i).first()).toBeVisible()
})

test('every main page renders without a route error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const path of [
    '/detect',
    '/transactions',
    '/analytics',
    '/models',
    '/explainability',
    '/reports',
    '/settings',
  ]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('scores a sample transaction end to end', async ({ page }) => {
  await page.goto('/detect')
  await page.getByRole('button', { name: /load sample/i }).click()
  await page.getByRole('menuitem', { name: /sample labelled fraud/i }).click()
  await page.getByRole('button', { name: /predict transaction/i }).click()
  await expect(page.getByText(/fraud probability/i).first()).toBeVisible({ timeout: 15_000 })
})

test('unknown routes show the 404 page', async ({ page }) => {
  await page.goto('/does-not-exist')
  await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible()
})
