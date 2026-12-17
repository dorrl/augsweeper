import { test, expect, type Page } from '@playwright/test'
import { Game } from '../src/game/game'
import { trees } from '../src/game/catalog'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function start(p: Page, seed = '4') {
  await p.goto('./')
  await p.locator('.level').last().click()
  await button(p, '랜덤 시드').click()
  await p.getByRole('textbox').fill(seed)
  await button(p, '적용').click()
  await button(p, '게임 시작').click()
  await expect(p.getByTestId('board')).toBeVisible()
}
async function center(p: Page, offset = 0) {
  const board = p.getByTestId('board')
  const rect = (await board.boundingBox())!
  return { x: Math.floor(rect.width / 2) + 13 + offset, y: Math.floor(rect.height / 2) + 13 }
}
test('production assets resolve relative to the deployment directory', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('script[type="module"]')).toHaveAttribute('src', /^\.\/assets\/.+\.js$/)
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute(
    'href',
    /^\.\/assets\/.+\.css$/,
  )
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', './icon.svg')
  await expect(page.locator('.brand img')).toHaveAttribute('src', './icon.svg')
  await expect(page.locator('.hero')).toHaveCSS('display', 'flex')
})
test('home practice board reacts to difficulty, keyboard and reset without starting a run', async ({
  page: p,
}) => {
  await p.goto('./')
  const tiles = p.locator('.study .square')
  const open = p.locator('.study .dug')
  const bonus = button(p, '연쇄 굴착 체험')
  await expect(tiles.first()).toHaveCSS('box-shadow', 'none')
  await expect(tiles.first()).toHaveCSS('background-color', 'rgb(220, 225, 233)')
  await expect(p.locator('.study .pennant').first()).toHaveCSS(
    'background-color',
    'rgb(255, 234, 216)',
  )
  const clue = p.locator('.study .dug:not(.pennant)').first()
  await expect(clue).toHaveCSS('background-color', 'rgb(246, 247, 249)')
  await clue.hover()
  await expect(clue).toHaveCSS('outline-color', 'rgb(52, 105, 239)')
  for (const [i, count] of [80, 99, 120].entries()) {
    await p.locator('.level').nth(i).click()
    await expect(tiles).toHaveCount(count)
    const before = await open.count()
    await bonus.hover()
    await expect(p.locator('.study .near')).toHaveCount(8)
    await bonus.focus()
    await p.keyboard.press('ArrowLeft')
    await expect(bonus).not.toBeFocused()
    await p.keyboard.press('ArrowRight')
    await expect(bonus).toBeFocused()
    await p.keyboard.press('Enter')
    await expect(open).toHaveCount(before + 4)
    await expect(p.locator('.sampleCaption')).toContainText('3개')
    await button(p, '연습판 초기화').click()
    await expect(open).toHaveCount(before)
  }
  await p.reload()
  await expect(button(p, '게임 시작')).toBeVisible()
  await expect(button(p, '이어하기')).toHaveCount(0)
})

test('home preview and practice leave the saved board intact on a small screen', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 667 })
  await start(p, '0')
  await p.getByTestId('board').click({ position: await center(p) })
  await button(p, '일시 정지').click()
  await button(p, '홈으로').click()
  await expect(p.locator('.sample canvas')).toBeVisible()
  await expect(p.locator('.saveInfo')).toContainText('19칸')
  await expect(button(p, '이어하기')).toBeInViewport({ ratio: 1 })
  await button(p, '연습판 보기').click()
  await button(p, '연쇄 굴착 체험').click()
  await button(p, '저장된 판').click()
  await expect(p.locator('.sample canvas')).toBeVisible()
  await p.reload()
  await button(p, '이어하기').click()
  await expect(p.locator('.meter')).toContainText('19 / 20칸')
})

test('home, catalog, settings and guide', async ({ page: p }) => {
  await p.goto('./')
  await expect(p.locator('h1')).toHaveText('증강 지뢰찾기')
  await expect(p.locator('.level')).toHaveCount(3)
  await button(p, '증강 도감').click()
  await expect(p.locator('dialog details')).toHaveCount(20)
  await p.locator('summary').first().click()
  await expect(p.locator('details[open] .branch')).toHaveCount(9)
  await p.locator('details[open] .rare .demoToggle').click()
  await expect(p.locator('.rare .miniDemo')).toBeVisible()
  await button(p, '해로운 증강 20').click()
  await expect(p.locator('dialog .entry')).toHaveCount(20)
  await expect(p.locator('dialog')).not.toContainText(/대각선 감지|육각 감지/)
  for (const name of ['시간 압박', '강화 손실']) {
    await button(p, name + ' 미리보기').click()
    await expect(p.getByRole('img', { name: name + ' 효과 예시' })).toBeVisible()
  }
  await button(p, '보급 5').click()
  await expect(p.locator('dialog .entry')).toHaveCount(5)
  await expect(p.locator('dialog')).toContainText('예비 배터리')
  await expect(p.locator('dialog')).toContainText('안전 표식')
  await p.keyboard.press('Escape')
  await button(p, '설정').click()
  await p.getByLabel('애니메이션').selectOption('off')
  await p.getByRole('switch', { name: '색각 보조 · 고대비 숫자' }).click()
  await p.reload()
  await button(p, '설정').click()
  await expect(p.getByLabel('애니메이션')).toHaveValue('off')
  await expect(p.getByRole('switch', { name: '색각 보조 · 고대비 숫자' })).toBeChecked()
  await button(p, '닫기').click()
  await button(p, '게임 방법').click()
  await expect(p.getByRole('dialog')).toContainText('3×3')
})
test('queue, 3-card reward, restore, curse and resume', async ({ page: p }) => {
  await start(p)
  await p.getByTestId('board').click({ position: await center(p) })
  const cards = p.getByTestId('reward')
  await expect(cards).toHaveCount(3)
  await expect(p.locator('.cardIntro')).toContainText('남은 선택 5회')
  await cards.first().click()
  await expect(p.locator('.cardIntro')).toContainText('2번째')
  const text = await cards.allTextContents()
  expect(text.some((t) => t.includes('초기 강화'))).toBeTruthy()
  await p.reload()
  await expect(cards).toHaveCount(3)
  expect(await cards.allTextContents()).toEqual(text)
  for (let i = 2; i < 5; i++) {
    await expect(p.locator('.cardIntro')).toContainText(i + '번째')
    await cards.first().click()
  }
  await expect(p.locator('.cardIntro')).toContainText('5번째')
  await expect(p.getByRole('dialog')).toContainText('해로운 증강')
  await cards.first().click()
  await expect(cards).toHaveCount(0)
  await expect(p.locator('.meter')).toContainText('87 / 300칸')
  await expect(p.locator('.curses details')).toHaveCount(1)
  await button(p, '일시 정지').click()
  await button(p, '홈으로').click()
  await button(p, '이어하기').click()
  await expect(p.locator('.meter')).toContainText('87 / 300칸')
})
test('flagging, zoom and two-stage minimap navigation without digging', async ({ page: p }) => {
  await start(p, '0')
  const board = p.getByTestId('board')
  await board.click({ button: 'right', position: await center(p, 110) })
  await expect(p.locator('.stats')).toContainText('1799')
  await board.click({ position: await center(p) })
  await expect(p.locator('.meter')).toContainText('19 / 20칸')
  await button(p, '확대').click()
  const box = p.getByTestId('mini-map').locator('span')
  const before = await box.getAttribute('style')
  await p.getByTestId('mini-map').click()
  await expect(p.getByTestId('large-map').locator('span').first()).toHaveAttribute('style', before!)
  await p.getByTestId('large-map').click({ position: { x: 22, y: 26 } })
  await expect(box).not.toHaveAttribute('style', before!)
  await expect(p.getByTestId('large-map')).toHaveCount(0)
  await expect(button(p, '125%')).toBeVisible()
  await expect(p.locator('.meter')).toContainText('19 / 20칸')
  await p.keyboard.press('f')
  await expect(button(p, '125%')).toHaveCount(0)
})
test('loss, board inspection, and replay by seed', async ({ page: p }) => {
  await start(p, '0')
  const g = new Game(2, '0')
  g.dig(5050)
  const mine = g.mines.findIndex(
    (m, i) => m === 1 && Math.abs((i % 100) - 50) < 5 && Math.abs(Math.floor(i / 100) - 50) < 5,
  )
  expect(mine).toBeGreaterThan(-1)
  const board = p.getByTestId('board')
  const pos = await center(p)
  await board.click({ position: pos })
  await board.click({
    position: {
      x: pos.x + ((mine % 100) - 50) * 32,
      y: pos.y + (Math.floor(mine / 100) - 50) * 32,
    },
  })
  await expect(p.getByRole('dialog')).toContainText('지뢰를 밟았어요')
  await button(p, '게임판 살펴보기').click()
  await button(p, '결과 보기').click()
  await button(p, '다시 도전').click()
  await expect(p.locator('.meter')).toContainText('0 / 20칸')
  await board.click({ position: pos })
  await expect(p.locator('.meter')).toContainText('19 / 20칸')
})
test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 })
  test('touch navigation, flags and cards', async ({ page: p }) => {
    await start(p)
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await button(p, '전체 지도 열기').tap()
    await p.getByTestId('large-map').tap()
    await button(p, '깃발 모드 전환').tap()
    const board = p.getByTestId('board')
    const pos = await center(p)
    await board.tap({ position: pos })
    await expect(p.locator('.stats')).toContainText('1799')
    await board.tap({ position: pos })
    await button(p, '깃발 모드 전환').tap()
    await board.tap({ position: pos })
    await expect(p.getByTestId('reward')).toHaveCount(3)
    await expect(p.locator('.cardIntro')).toContainText('1번째')
    await p.locator('.demoToggle').nth(1).tap()
    await expect(p.locator('.card .miniDemo')).toBeVisible()
    await expect(p.locator('.cardIntro')).toContainText('1번째')
    await p.getByTestId('reward').nth(1).tap()
    await expect(p.locator('.chosen .pickCheck')).toBeVisible()
    // The selection must already be saved while the check mark is still animating.
    await p.reload()
    await expect(p.locator('.cardIntro')).toContainText('2번째')
    await expect(p.locator('.basic .originalPower').first()).toContainText(trees.banner.base[1])
    const hand = await p.getByTestId('reward').allTextContents()
    await p.locator('.owned button').tap()
    await expect(p.locator('.powerDetails canvas')).toHaveAccessibleName('깃발 전문가 효과 예시')
    await button(p, '닫기').tap()
    expect(await p.getByTestId('reward').allTextContents()).toEqual(hand)
  })
})

test('preview is independent and a rolled transcendent final survives reload', async ({
  page: p,
}) => {
  await start(p, '83')
  await expect(p.locator('.slot')).toHaveCount(6)
  await p.getByTestId('board').click({ position: await center(p) })
  await expect(p.locator('.card.new')).toHaveCount(3)
  const cards = p.getByTestId('reward')
  const before = await cards.allTextContents()
  await cards.nth(1).hover()
  await expect(cards.nth(1).locator('.miniDemo canvas')).toBeVisible()
  await cards.first().hover()
  await expect(cards.first().locator('.miniDemo canvas')).toBeVisible()
  await expect(p.locator('.miniDemo')).toHaveCount(1)
  await p.locator('.modalHead').hover()
  await expect(p.locator('.miniDemo')).toHaveCount(0)
  expect(await cards.allTextContents()).toEqual(before)
  await cards.first().click()
  await expect(p.locator('.chosen')).toHaveCSS('animation-name', 'chosen')
  await expect(p.locator('.new .originalPower')).toHaveCount(0)
  await expect(p.locator('.basic .originalPower').first()).toContainText(trees.strike.base[1])
  await expect(p.locator('.basic .rewardDesc').first()).toHaveText(trees.strike.A[1])
  await p.locator('.basic .chooseCard').first().click()
  await expect(p.locator('.advanced .originalPower').first()).toContainText(trees.strike.base[1])
  await p.locator('.advanced .chooseCard').first().click()
  await expect(p.locator('.rare .badge')).toContainText('초월 강화')
  await expect(p.locator('.rare .originalPower')).toContainText(trees.strike.base[1])
  await expect(p.locator('.rare .comparison')).toContainText('일반 최종')
  await p.reload()
  await expect(p.locator('.rare')).toContainText('궤도 타격')
  await p.locator('.rare .chooseCard').click()
  await expect(p.locator('.slot.ascended')).toContainText('정밀 타격')
  await expect(p.locator('.effectNotes .gold')).toContainText('초월')
  await expect(p.locator('.card.curse')).toHaveCount(3)
  await cards.filter({ hasText: '봉인된 대지' }).click()
  await expect(cards).toHaveCount(0)
  await p.reload()
  await expect(p.locator('.slot.ascended')).toContainText('정밀 타격')
  await expect(p.locator('.effectNotes')).toHaveCount(0)
  await p.locator('.slot.ascended').click()
  await expect(p.locator('.powerDetails canvas')).toHaveAccessibleName('궤도 타격 효과 예시')
  await expect(p.locator('.powerDetails')).toContainText(trees.strike.base[1])
  await p.keyboard.press('Escape')

  // Charge the equipped ability without starting another reward round.
  const g = new Game(2, '83')
  g.dig(5050)
  const cells = g.square(5050, 6).filter((i) => g.numbers[i] && !g.mines[i] && !g.open[i])
  const pos = await center(p)
  for (const i of cells.slice(0, 15)) {
    await p.getByTestId('board').click({
      position: {
        x: pos.x + ((i % 100) - 50) * 32,
        y: pos.y + (Math.floor(i / 100) - 50) * 32,
      },
    })
  }
  await button(p, '정밀 타격 효과 보기').click()
  await expect(p.locator('.powerDetails canvas')).toBeVisible()
  await button(p, '닫기').click()
  await p.locator('.slot.ready').click()
  await expect(p.locator('.slot.aiming')).toHaveCount(1)
  await expect(p.locator('.powerDetails')).toHaveCount(0)
})
for (const motion of ['full', 'reduced', 'off'] as const) {
  test('dig reveal and ability preview in ' + motion + ' mode', async ({ page: p }) => {
    const time = Date.now()
    await p.clock.install({ time: new Date(time) })
    await p.addInitScript(
      (motion) => localStorage.setItem('augPrefs', JSON.stringify({ motion })),
      motion,
    )
    await start(p)
    await p.clock.pauseAt(new Date(time + 60_000))
    await p.clock.runFor(32)
    await p.getByTestId('board').click({ position: await center(p) })

    // Seed 4 opens both the origin and the cell nine columns to its left.
    const cover = () =>
      p.locator('canvas.boardEffects').evaluate((canvas: HTMLCanvasElement) => {
        const ctx = canvas.getContext('2d')!
        const x = canvas.width / 2 + 16,
          y = canvas.height / 2 + 16
        return [0, 9].map((col) => ctx.getImageData(x - col * 32, y, 1, 1).data[3])
      })
    await p.clock.runFor(48)
    const [near, far] = await cover()
    if (motion === 'full') {
      expect(near).toBe(0)
      expect(far).toBe(255)
    } else if (motion === 'reduced') {
      expect(near).toBeGreaterThan(0)
      expect(near).toBeLessThan(far)
      expect(far).toBeLessThan(255)
      await expect(p.getByTestId('reward')).toHaveCount(0)
    } else expect([near, far]).toEqual([0, 0])
    await p.clock.fastForward(192)
    const [, late] = await cover()
    if (motion === 'reduced') expect(late).toBeGreaterThan(0)
    else expect(late).toBe(0)
    await p.clock.fastForward(160)
    expect(await cover()).toEqual([0, 0])

    await button(p, '두 번째 기회 미리보기').click()
    const preview = p.locator('.miniDemo canvas')
    await expect(preview).toBeVisible()
    const frames = new Set<string>()
    for (let i = 0; i < 3; i++) {
      await p.clock.fastForward(500)
      frames.add(await preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()))
    }
    expect(frames.size).toBe(motion === 'off' ? 1 : 3)
  })
}

test('reduced motion setting and immediate static previews', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto('./')
  await button(p, '설정').click()
  await expect(p.getByLabel('애니메이션')).toHaveValue('reduced')
  await p.getByLabel('애니메이션').selectOption('off')
  await button(p, '닫기').click()
  await start(p)
  await p.getByTestId('board').click({ position: await center(p) })
  await expect(p.locator('.card').first()).toHaveCSS('animation-name', 'none')
  await p.getByTestId('reward').first().hover()
  await expect(p.locator('.miniDemo')).toBeVisible()
  await p.getByTestId('reward').first().click()
  await expect(p.locator('.cardIntro')).toContainText('2번째')
})

async function firstCurse(p: Page, seed: string, choices: number[]) {
  await p.addInitScript(() => localStorage.setItem('augPrefs', JSON.stringify({ motion: 'off' })))
  await start(p, seed)
  await p.getByTestId('board').click({ position: await center(p) })
  for (const i of choices) await p.getByTestId('reward').nth(i).click()
  await expect(p.locator('.card.curse')).toHaveCount(3)
}

test('dig timer survives pauses and reloads, resets on digs and ends a run', async ({
  page: p,
}) => {
  await p.clock.install()
  await firstCurse(p, '9', [0, 0, 1, 1])
  await p.getByTestId('reward').filter({ hasText: '시간 압박' }).click()
  const bar = p.getByRole('progressbar', { name: '다음 삽질까지 남은 시간' })
  await expect(bar).toHaveAttribute('aria-valuenow', '60')
  await p.clock.fastForward(30_000)
  await expect(bar).toHaveAttribute('aria-valuenow', /^(29|30)$/)
  await p.reload()
  await expect(bar).toHaveAttribute('aria-valuenow', /^(28|29|30)$/)
  await expect(p.locator('.stats')).toContainText(/00:3[0-2]/)
  await button(p, '일시 정지').click()
  await p.clock.fastForward(70_000)
  await button(p, '계속하기').click()
  await expect(bar).toHaveAttribute('aria-valuenow', /^(28|29|30)$/)
  const board = p.getByTestId('board')
  await board.click({ button: 'right', position: await center(p, -96) })
  await expect(bar).toHaveAttribute('aria-valuenow', /^(28|29|30)$/)
  const pos = await center(p)
  await board.click({ position: { x: pos.x, y: pos.y + 64 } })
  await expect(bar).toHaveAttribute('aria-valuenow', '60')
  await p.clock.fastForward(51_000)
  await expect(p.locator('.digTimer.urgent')).toBeInViewport()
  await button(p, '일시 정지').click()
  await button(p, '홈으로').click()
  await p.reload()
  await button(p, '이어하기').click()
  await expect(bar).toHaveAttribute('aria-valuenow', /^[1-9]$/)
  await p.clock.fastForward(10_000)
  await expect(p.getByRole('dialog')).toContainText('삽질 시간이 끝났어요')
  await expect(p.getByRole('dialog')).not.toContainText('지뢰를 밟았어요')
  await button(p, '다시 도전').click()
  await expect(bar).toHaveCount(0)
})

test('reload keeps both clocks even if the final IndexedDB write is lost', async ({ page: p }) => {
  await p.clock.install()
  await firstCurse(p, '9', [0, 0, 1, 1])
  await p.getByTestId('reward').filter({ hasText: '시간 압박' }).click()
  const bar = p.getByRole('progressbar', { name: '다음 삽질까지 남은 시간' })
  await expect(bar).toHaveAttribute('aria-valuenow', '60')
  // Keep the last successfully saved board, but drop subsequent writes in this document.
  await p.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Document is closing', 'AbortError')
    }
  })
  await p.clock.fastForward(17_000)
  await expect(bar).toHaveAttribute('aria-valuenow', /^(42|43)$/)
  await p.reload()
  await expect(bar).toHaveAttribute('aria-valuenow', /^(41|42|43)$/)
  await expect(p.locator('.stats')).toContainText(/00:1[7-9]/)
})

test('downgrade card names the exact target and keeps its final lock on mobile', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await firstCurse(p, '4', [0, 1, 1, 0])
  const card = p.getByTestId('reward').filter({ hasText: '강화 손실' })
  await expect(card.locator('.downgradeTarget')).toHaveText('두 번째 기회 · 2강 → 1강')
  await p.reload()
  await expect(card.locator('.downgradeTarget')).toHaveText('두 번째 기회 · 2강 → 1강')
  await card.click()
  const slot = p.locator('.slot').filter({ hasText: '두 번째 기회' })
  await expect(slot.locator('.finalLock')).toBeVisible()
  await expect(slot.locator('.filled')).toHaveCount(1)
  await p.reload()
  await expect(p.locator('.slot .finalLock')).toHaveCount(1)
  await slot.click()
  await expect(p.locator('.powerDetails')).toContainText('최종 강화 불가')
  await expect(p.locator('.powerDetails')).toContainText('생존 본능')
  await expect(p.locator('.powerDetails')).not.toContainText('반격')
})

test('endgame flag review navigates to each mistake and survives a reload', async ({ page: p }) => {
  await start(p, '0')
  await p.getByTestId('board').click({ position: await center(p) })
  await button(p, '일시 정지').click()
  await button(p, '홈으로').click()
  await expect(button(p, '이어하기')).toBeVisible()
  await p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('augsweeper')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('games', 'readwrite')
      const store = tx.objectStore('games')
      const req = store.get('current')
      req.onsuccess = () => {
        const save = req.result
        const g: Game = save.game
        // Two manual mistakes in opposite corners. All real mines are already confirmed.
        const first = g.mines.indexOf(0),
          last = g.mines.lastIndexOf(0)
        for (let i = 0; i < g.total; i++) {
          g.flags[i] = g.mines[i] ? 2 : i === first || i === last ? 1 : 0
          g.open[i] = g.flags[i] ? 0 : 1
        }
        g.flagCount = g.mineCount + 2
        g.revealed = g.total - g.flagCount
        g.claimed = 31
        store.put(save, 'current')
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
    sessionStorage.setItem('augRoute', 'playing')
  })
  await p.reload()
  const counter = p.getByTitle('남은 지뢰')
  await expect(counter).toHaveText('-2')
  await expect(p.locator('.stats')).toContainText('99.9%')
  await button(p, '깃발 모드 전환').click()
  await p.keyboard.press('f')
  const cell = p.locator('.board .reviewMarker')
  for (const left of [2, 1]) {
    await expect(p.locator('.flagReview')).toContainText('안전 칸 ' + left + '개 남음')
    await button(p, '깃발 점검').click()
    await expect(counter).toHaveText(left === 2 ? '-1' : '0')
    await expect(cell).toBeInViewport()
    await expect(button(p, '깃발 모드 전환')).toHaveAttribute('aria-pressed', 'false')
    if (left === 2) {
      await p.reload()
      await expect(counter).toHaveText('-1')
      await expect(button(p, '표식으로 이동')).toBeVisible()
      await p.setViewportSize({ width: 390, height: 844 })
      await button(p, '표식으로 이동').click()
    }
    await expect(cell).toBeInViewport()
    const box = (await cell.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(40)
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  await expect(p.getByRole('dialog')).toContainText('모든 땅을 밝혔어요')
  await expect(p.locator('.stats')).toContainText('100.0%')
  await expect(p.locator('.flagReview')).toHaveCount(0)
})
