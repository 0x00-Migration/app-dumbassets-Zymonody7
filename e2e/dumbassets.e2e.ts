import { test, expect } from 'acdev/test'
import { join } from 'node:path'

const photo = join(import.meta.dir, 'fixtures', 'photo.png')
const receipt = join(import.meta.dir, 'fixtures', 'receipt.pdf')

function futureDateDaysFromNow(days: number): string {
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  return target.toISOString().split('T')[0]
}

// PIN protection is enabled by default with PIN '1234'.
async function unlock(app: any, pin = '1234') {
  const firstDigit = app.getByLabel('PIN digit 1')
  const addAssetBtn = app.getByRole('button', { name: 'Add Asset' })
  await expect(firstDigit.or(addAssetBtn)).toBeVisible()
  if (await firstDigit.isVisible()) {
    for (let i = 0; i < pin.length; i++) {
      await app.getByLabel(`PIN digit ${i + 1}`).fill(pin[i])
    }
  }
  await expect(addAssetBtn).toBeVisible()
}

test('PIN gate, asset/component CRUD with confirm dialog, search, tags, portfolio summary, duplicate, and CSV export', async ({ app }) => {
  // Verify wrong PIN shows error, then valid default PIN 1234 unlocks
  await expect(app!.getByLabel('PIN digit 1')).toBeVisible()
  for (let i = 0; i < 4; i++) {
    await app!.getByLabel(`PIN digit ${i + 1}`).fill('0')
  }
  await expect(app!.locator('.pin-error')).toContainText('Incorrect PIN')
  await unlock(app!, '1234')

  // Create asset with warranty 15 days from today and tag 'laptop'
  await app!.getByRole('button', { name: 'Add Asset' }).click()
  await app!.locator('#assetName').fill('Test Laptop')
  await app!.locator('#assetManufacturer').fill('Apple')
  await app!.locator('#assetModel').fill('MacBook Pro 14')
  await app!.locator('#assetSerial').fill('SN-E2E-001')
  await app!.locator('#assetPrice').fill('2499')
  await app!.locator('#assetWarrantyExpiration').evaluate((el, value) => {
    const input = el as HTMLInputElement
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, futureDateDaysFromNow(15))
  await app!.locator('#assetTags').fill('laptop')
  await app!.locator('#assetTags').press('Enter')
  await app!.getByRole('button', { name: 'Save' }).click()

  await expect(app!.getByRole('heading', { name: 'Test Laptop' })).toBeVisible()
  await expect(app!.locator('#assetDetails .tag', { hasText: 'laptop' })).toBeVisible()

  // Add component M3 Max, then delete it via the in-page Confirm dialog
  await app!.getByRole('button', { name: '+ Add Component' }).click()
  await app!.locator('#subAssetName').fill('M3 Max')
  await app!.getByRole('button', { name: 'Save' }).click()
  await expect(app!.getByText('M3 Max')).toBeVisible()

  await app!.locator('.sub-asset-item .delete-sub-btn').click()
  await expect(app!.locator('#confirmDialog')).toBeVisible()
  await app!.locator('#confirmDialogOk').click()
  await expect(app!.locator('.sub-asset-item')).toHaveCount(0)

  // Search assets
  await app!.getByPlaceholder('Search assets...').fill('MacBook')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(1)
  await app!.getByPlaceholder('Search assets...').fill('nothing-matches')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(0)
  await app!.getByPlaceholder('Search assets...').fill('')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(1)

  // Feature 1: Tag Overview
  const tagChip = app!.locator('#tagSummary .tag-summary-chip').filter({ hasText: 'laptop (1)' })
  await expect(tagChip).toBeVisible()
  await tagChip.click()
  await expect(app!.getByPlaceholder('Search assets...')).toHaveValue('laptop')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(1)
  await app!.getByPlaceholder('Search assets...').fill('')

  // Feature 2: Portfolio Summary & Warranty Alert Bar
  await expect(app!.locator('#portfolioSummary')).toContainText('Assets: 1')
  const expiringChip = app!.locator('#portfolioSummary .portfolio-filter-chip').filter({ hasText: 'Expiring Soon (1)' })
  await expect(expiringChip).toBeVisible()
  await expiringChip.click()
  await expect(expiringChip).toHaveAttribute('aria-pressed', 'true')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(1)
  await expiringChip.click()
  await expect(expiringChip).toHaveAttribute('aria-pressed', 'false')

  // Feature 3: Duplicate Asset
  await app!.getByRole('button', { name: 'Duplicate' }).click()
  await expect(app!.getByRole('heading', { name: 'Test Laptop (Copy)' })).toBeVisible()
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(2)

  // Feature 4: Export CSV
  await app!.getByRole('button', { name: 'Export CSV' }).click()
  await expect(app!.getByText('Assets exported to CSV!')).toBeVisible()
  const csvCheck = await app!.evaluate(`(async () => {
    const res = await fetch('/api/export/csv', { credentials: 'include' });
    return {
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      body: await res.text(),
    };
  })()`)
  expect(csvCheck.status).toBe(200)
  expect(csvCheck.contentType).toContain('text/csv')
  expect(csvCheck.body).toContain('Test Laptop')
  expect(csvCheck.body).toContain('Test Laptop (Copy)')
})

test('uploads a photo and a PDF receipt and keeps both after save', async ({ app, acde }) => {
  await unlock(app!, '1234')

  await app!.getByRole('button', { name: 'Add Asset' }).click()
  await app!.locator('#assetName').fill('Photo and Receipt Asset')
  await app!.getByRole('button', { name: 'Save' }).click()
  await expect(app!.getByRole('heading', { name: 'Photo and Receipt Asset' })).toBeVisible()

  await app!.getByRole('button', { name: 'Edit' }).click()

  await acde.chooseFiles([photo])
  await app!.locator('.file-upload-box[data-target="assetPhoto"]').evaluate((element) => element.click())
  await expect(app!.locator('#photoPreview img')).toHaveCount(1)

  await acde.chooseFiles([receipt])
  await app!.locator('.file-upload-box[data-target="assetReceipt"]').evaluate((element) => element.click())
  await expect(app!.locator('#receiptPreview .file-preview-item')).toHaveCount(1)

  await app!.getByRole('button', { name: 'Save' }).click()

  await expect(app!.locator('img[src*="/Images/"]').first()).toBeVisible()
  await expect(app!.locator('.file-item.receipt a[href*="/Receipts/"]').first()).toBeVisible()
})
