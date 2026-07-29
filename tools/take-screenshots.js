import { firefox } from 'playwright'
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'

async function run() {
  const preview = spawn('npx', ['vite', 'preview', '--port', '4173'], { cwd: process.cwd() })
  await new Promise((resolve) => setTimeout(resolve, 1500))

  try {
    const browser = await firefox.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })

    console.log('Navigating to http://localhost:4173...')
    await page.goto('http://localhost:4173', { waitUntil: 'networkidle' })

    const outDir = path.resolve('docs/images')
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true })
    }

    // If an existing fight is loaded, click "End combat" to return to fresh PrepScreen
    const endCombatBtn = page.locator('button:has-text("End combat")')
    if (await endCombatBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await endCombatBtn.click()
      await page.waitForTimeout(300)
    }

    // Wait for PrepScreen creature search input
    const enemyInput = page.locator('input[aria-label="Add a creature by name"]')
    await enemyInput.waitFor({ state: 'visible', timeout: 5000 })
    await enemyInput.fill('Goblin')
    await page.waitForTimeout(300)

    const goblinOpt = page.locator('.suggestions button:has-text("Goblin")').first()
    if (await goblinOpt.isVisible()) {
      await goblinOpt.click()
    }

    // Add a saved PC (e.g. Ervid Haine or Val)
    const savedChip = page.locator('.saved-chip').first()
    if (await savedChip.isVisible({ timeout: 2000 }).catch(() => false)) {
      await savedChip.click()
    } else {
      await page.locator('button:has-text("Add blank character")').click()
    }

    await page.waitForTimeout(300)

    // Capture 1: Authentic Prep Screen
    await page.screenshot({ path: path.join(outDir, 'prep_screen.jpg'), quality: 90 })
    console.log('✅ Captured authentic docs/images/prep_screen.jpg')

    // Click "Set initiative →"
    const setInitBtn = page.locator('button:has-text("Set initiative")')
    await setInitBtn.click()
    await page.waitForTimeout(300)

    // Fill PC d20 roll & HP if needed
    const pcRoll = page.locator('input[placeholder="roll"]').first()
    if (await pcRoll.isVisible()) {
      await pcRoll.fill('15')
    }
    const hpMaxInput = page.locator('input[placeholder="max"]').first()
    if (await hpMaxInput.isVisible()) {
      const val = await hpMaxInput.inputValue()
      if (!val || val === '0') await hpMaxInput.fill('10')
    }
    const hpCurInput = page.locator('input[placeholder="cur"]').first()
    if (await hpCurInput.isVisible()) {
      const val = await hpCurInput.inputValue()
      if (!val || val === '0') await hpCurInput.fill('10')
    }

    await page.waitForTimeout(300)

    // Click "Start combat →"
    const startBtn = page.locator('button:has-text("Start combat")')
    await startBtn.click()

    // Wait for LiveScreen
    await page.waitForSelector('.ruling-col', { timeout: 5000 })
    console.log('✅ Successfully entered LiveScreen!')

    // Select target in InitiativeRail
    const targetItem = page.locator('.init-item:not(.active)').first()
    if (await targetItem.isVisible()) {
      await targetItem.click()
      await page.waitForTimeout(300)
    }

    // Select attack in ActionPicker
    const attackCard = page.locator('.action-grid button.action').first()
    if (await attackCard.isVisible()) {
      await attackCard.click()
      await page.waitForTimeout(300)
    }

    // Capture 2: Authentic Live Dashboard
    await page.screenshot({ path: path.join(outDir, 'live_dashboard.jpg'), quality: 90 })
    console.log('✅ Captured authentic docs/images/live_dashboard.jpg')

    // Open "Call save" modal
    await page.locator('button:has-text("Call save")').click()
    await page.waitForSelector('.save-panel', { timeout: 5000 })
    await page.waitForTimeout(300)

    // Capture 3: Authentic Save Panel Modal
    await page.screenshot({ path: path.join(outDir, 'save_panel.jpg'), quality: 90 })
    console.log('✅ Captured authentic docs/images/save_panel.jpg')

    await browser.close()
    console.log('🎉 ALL THREE AUTHENTIC UI SCREENSHOTS CAPTURED SUCCESSFULLY!')
  } finally {
    preview.kill()
  }
}

run().catch((err) => {
  console.error('Screenshot process failed:', err)
  process.exit(1)
})
