import { test, expect } from 'acdev/test'
import { join } from 'node:path'

const photo = join(import.meta.dir, 'fixtures', 'photo.png')

// PIN protection is off by default; when DUMBASSETS_PIN is set the in-page
// gate shows four digit boxes. Fill them if present, then wait for the app.
async function unlock(app: any) {
  const firstDigit = app.getByLabel('PIN digit 1')
  if (await firstDigit.count() > 0) {
    for (let digit = 1; digit <= 4; digit++) {
      await app.getByLabel(`PIN digit ${digit}`).fill(String(digit))
    }
  }
  await expect(app.getByRole('button', { name: 'Add Asset' })).toBeVisible()
}

test('asset, component, tags and search', async ({ app }) => {
  await unlock(app!)

  await app!.getByRole('button', { name: 'Add Asset' }).click()
  await app!.locator('#assetName').fill('Test Laptop')
  await app!.locator('#assetManufacturer').fill('Apple')
  await app!.locator('#assetModel').fill('MacBook Pro 14')
  await app!.locator('#assetSerial').fill('SN-E2E-001')
  await app!.locator('#assetPrice').fill('2499')
  await app!.locator('#assetTags').fill('laptop')
  await app!.locator('#assetTags').press('Enter')
  await app!.getByRole('button', { name: 'Save' }).click()

  await expect(app!.getByRole('heading', { name: 'Test Laptop' })).toBeVisible()
  await expect(app!.getByText('laptop', { exact: true })).toBeVisible()

  await app!.getByRole('button', { name: '+ Add Component' }).click()
  await app!.locator('#subAssetName').fill('M3 Max')
  await app!.getByRole('button', { name: 'Save' }).click()
  await expect(app!.getByText('M3 Max')).toBeVisible()

  await app!.getByPlaceholder('Search assets...').fill('MacBook')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(1)
  await app!.getByPlaceholder('Search assets...').fill('nothing-matches')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(0)
  await app!.getByPlaceholder('Search assets...').fill('')

  // New feature: the tag overview counts assets per tag and filters on click.
  const tagChip = app!.locator('#tagSummary .tag-summary-chip').filter({ hasText: 'laptop (1)' })
  await expect(tagChip).toBeVisible()
  await tagChip.click()
  await expect(app!.getByPlaceholder('Search assets...')).toHaveValue('laptop')
  await expect(app!.locator('#assetList .asset-item')).toHaveCount(1)
})

test('uploads a photo and keeps it after save', async ({ app, acde }) => {
  await unlock(app!)

  await app!.getByRole('button', { name: 'Add Asset' }).click()
  await app!.locator('#assetName').fill('Photo Asset')
  await app!.getByRole('button', { name: 'Save' }).click()
  await expect(app!.getByRole('heading', { name: 'Photo Asset' })).toBeVisible()

  await app!.getByRole('button', { name: 'Edit' }).click()
  await acde.chooseFiles([photo])
  // The runtime's hit test reports the upload box as covered by its own form,
  // so trigger the box's click handler directly; the picker is what matters.
  await app!.locator('.file-upload-box[data-target="assetPhoto"]').evaluate((element) => element.click())
  await expect(app!.locator('#photoPreview img')).toHaveCount(1)
  await app!.getByRole('button', { name: 'Save' }).click()

  await expect(app!.locator('img[src*="/Images/"]').first()).toBeVisible()
})
