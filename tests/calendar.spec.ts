import { test, expect } from '@playwright/test'
import type { Page, Locator } from '@playwright/test'
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.column')).toHaveCount(7)
  await expect(page.locator('.event')).toHaveCount(0)
  await expect(page.locator('.weekday > span')).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  await page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem('tempo-plans-v1')!)
    const data = library.plans[0].data
    data.events = [
      { id: '1', day: 1, days: 0, title: 'Trail walk', calendar: 'health', start: 480, end: 540, icon: '' },
      {
        id: '2',
        day: 3,
        days: 0,
        title: 'Project sync',
        calendar: 'work',
        start: 600,
        end: 660,
        icon: 'Video',
      },
      {
        id: '3',
        day: 5,
        days: 0,
        title: 'Proofreading',
        calendar: 'work',
        start: 600,
        end: 660,
        icon: 'Video',
      },
    ]
    localStorage.setItem('tempo-plans-v1', JSON.stringify(library))
  })
  await page.reload()
})
async function box(loc: Locator) {
  const bounds = await loc.boundingBox()
  if (!bounds) throw new Error('Missing ' + loc)
  return bounds
}
async function hourHeight(page: Page) {
  return page.locator('.grid').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--hour')))
}
async function drag(page: Page, el: Locator, dx: number, dy: number) {
  const { x, y, width, height } = await box(el)
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 12 })
  await page.mouse.up()
}
test('moves horizontally without shifting the time, undo restores it', async ({ page }) => {
  const e = page.locator('.event').filter({ hasText: 'Trail walk' })
  const before = await box(e)
  const width = (await box(page.locator('.column').first())).width
  await drag(page, e, width, 38)
  expect((await box(e)).x).toBeCloseTo(before.x + width, 0)
  expect((await box(e)).y).toBe(before.y)
  await page.getByText('Undo').click()
  expect((await box(e)).x).toBe(before.x)
})
test('extending the right edge keeps the event on the hourly grid and survives reload', async ({ page }) => {
  const e = page.locator('.event').filter({ hasText: 'Project sync' })
  const before = await box(e)
  const width = (await box(page.locator('.column').first())).width
  await drag(page, e.locator('.extend'), width, -30)
  await page.reload()
  const after = await box(e)
  expect(after.width).toBeCloseTo(before.width + width, 0)
  expect(after.y).toBe(before.y)
  await e.click()
  await expect(page.getByLabel('Start time')).toHaveValue('10:00')
  await expect(page.getByLabel('End time')).toHaveValue('11:00')
  await expect(page.getByText('Same time each day', { exact: false })).toBeVisible()
})
test('drag and resize snap to time and stay within 7am to 10pm', async ({ page }) => {
  const e = page.locator('.event').filter({ hasText: 'Trail walk' })
  await drag(page, e, 0, (await hourHeight(page)) / 2)
  await expect(e).toContainText('8:30 – 9:30 AM')
  await drag(page, e.locator('.resize'), 0, (await hourHeight(page)) / 4)
  await expect(e).toContainText('8:30 – 9:45 AM')
  await drag(page, e, 0, -300)
  await expect(e).toContainText('7:00 – 8:15 AM')
  await expect(page.locator('.times div').last()).toHaveText('10 PM')
  await expect(page.locator('.times div').first()).toHaveText('7 AM')
})
test('create, color, hide, find, edit, remove and undo', async ({ page }) => {
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Event title').fill('New plan')
  await page.getByRole('dialog').getByRole('button', { name: 'Social' }).click()
  await page.getByRole('button', { name: 'Create event' }).click()
  const e = page.locator('.event').filter({ hasText: 'New plan' })
  await expect(e).toHaveAttribute('title', /Social/)
  await page.getByRole('checkbox', { name: 'Social' }).click()
  await expect(e).toHaveCount(0)
  await page.getByLabel('Search events').click()
  await page.getByPlaceholder('Search titles, notes, and categories').fill('new plan')
  await page.locator('.results button').first().click()
  await e.click()
  await page.getByLabel('Event title').fill('Revised plan')
  await page.getByText('Save changes').click()
  const revised = page.locator('.event').filter({ hasText: 'Revised plan' })
  await revised.click()
  await page.getByLabel('Delete event').click()
  await expect(revised).toHaveCount(0)
  await page.getByText('Undo').click()
  await expect(revised).toHaveCount(1)
})
test('collapse, change settings, clear all events', async ({ page }) => {
  await page.getByLabel('Collapse navigation').click()
  await expect(page.locator('.topbar')).toHaveCount(0)
  await page.getByLabel('Expand navigation').click()
  await page.getByLabel('Settings').click()
  await page.getByLabel('Time format').selectOption('24 hours')
  await page.getByText('Delete all events').click()
  await page.getByText('Confirm deleting all events').click()
  await expect(page.locator('.event')).toHaveCount(0)
  await expect(page.locator('.times div').last()).toHaveText('22:00')
  await page.getByText('Undo').click()
  await expect(page.locator('.event').first()).toBeVisible()
})
test('create a block by dragging through empty time', async ({ page }) => {
  const { x, y } = await box(page.locator('.board'))
  await page.mouse.move(x + 44, y + 11)
  await page.mouse.down()
  await page.mouse.move(x + 44, y + 10 + (await hourHeight(page)), { steps: 8 })
  await page.mouse.up()
  await expect(page.getByLabel('Start time')).toHaveValue('07:00')
  await expect(page.getByLabel('End time')).toHaveValue('08:00')
})
test('phone can scroll without losing hour or day headers', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const el = page.locator('.scroll')
  const before = await box(page.locator('.times'))
  const header = await box(page.locator('.week-head'))
  await el.evaluate((node) => node.scrollTo(290, 200))
  expect((await box(page.locator('.times'))).x).toBe(before.x)
  expect((await box(page.locator('.week-head'))).y).toBe(header.y)
  expect((await box(page.locator('.column').first())).width).toBeGreaterThan(110)
})

test('drag both directions into occupied slots without changing time', async ({ page }) => {
  const el = page.locator('.event').filter({ hasText: 'Project sync' })
  const width = (await box(page.locator('.column').first())).width
  const before = await box(el)
  await drag(page, el, 2 * width, 55)
  await expect(el).toHaveAttribute('title', /Fri · 10:00 – 11:00 AM/)
  expect((await box(el)).width).toBeLessThan(width * 0.6)
  await drag(page, el, -4 * width, -49)
  await expect(el).toHaveAttribute('title', /Mon · 10:00 – 11:00 AM/)
  expect((await box(el)).y).toBe(before.y)
})
test('extend left, shrink, move entire range', async ({ page }) => {
  const e = page.locator('.event').filter({ hasText: 'Project sync' })
  const width = (await box(page.locator('.column').first())).width
  await drag(page, e.locator('.extend'), -2 * width, 20)
  await expect(e).toHaveAttribute('title', /Mon – Wed · 10:00/)
  await drag(page, e.locator('.left'), width, 0)
  await expect(e).toHaveAttribute('title', /Tue – Wed · 10:00/)
  await drag(page, e, -width, -80)
  await expect(e).toHaveAttribute('title', /Mon – Tue · 10:00/)
})
test('delete persists and does not restore samples', async ({ page }) => {
  await page.getByLabel('Settings').click()
  await page.getByText('Delete all events').click()
  await page.getByText('Confirm deleting all events').click()
  await page.reload()
  await expect(page.locator('.weekday')).toHaveCount(7)
  await expect(page.locator('.event')).toHaveCount(0)
})

async function trackpad(page: Page, deltaY: number, y: number) {
  return page.locator('.board').evaluate(
    (el, { deltaY, y }) => {
      const e = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        clientY: y,
        deltaY,
      })
      el.dispatchEvent(e)
      return e.defaultPrevented
    },
    { deltaY, y },
  )
}

test('trackpad pinch holds the indicated time and changes only vertical spacing', async ({ page }) => {
  const event = page.locator('.event').filter({ hasText: 'Project sync' })
  const before = await box(event)
  const col = page.locator('.column').first()
  const bounds = await box(col)
  const ten = await box(page.locator('.times').getByText('10 AM', { exact: true }))
  expect(await trackpad(page, -70, ten.y + ten.height / 2)).toBe(true)
  await expect.poll(async () => (await box(col)).height).toBeGreaterThan(bounds.height * 1.9)
  const after = await box(event)
  expect(Math.abs(after.y - before.y)).toBeLessThan(2)
  expect(after.width).toBe(before.width)
  expect(after.x).toBe(before.x)
  expect((await box(col)).width).toBe(bounds.width)
  await drag(page, event, 0, (await hourHeight(page)) / 4)
  await expect(event).toContainText('10:15 – 11:15 AM')
  await trackpad(page, 500, before.y)
  await expect.poll(async () => (await box(col)).height).toBeCloseTo(bounds.height, 1)
  await expect(page.locator('.times div').first()).toBeInViewport()
  await expect(page.locator('.times div').last()).toBeInViewport()
  expect((await box(col)).width).toBe(bounds.width)
})

test('touch pinch over an event preserves horizontal scroll and cancels drag', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const scroll = page.locator('.scroll')
  await scroll.evaluate((el) => (el.scrollLeft = 80))
  const event = page.locator('.event').filter({ hasText: 'Trail walk' })
  const before = await box(event)
  const col = page.locator('.column').first()
  const bounds = await box(col)
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
  const finger = { x: before.x + 30, y: before.y + 15, id: 1 }
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [finger, { x: finger.x + 80, y: finger.y, id: 2 }],
  })
  for (const gap of [95, 120, 150]) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { ...finger, x: finger.x - (gap - 80) / 2 },
        { x: finger.x + 80 + (gap - 80) / 2, y: finger.y, id: 2 },
      ],
    })
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => (await box(col)).height).toBeGreaterThan(bounds.height * 1.6)
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.moving')).toHaveCount(0)
  expect((await box(col)).width).toBe(bounds.width)
  expect(await scroll.evaluate((el) => el.scrollLeft)).toBe(80)
  expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1)
  await expect(event).toContainText('8:00 – 9:00 AM')
})

test('Safari gesture scale is cumulative and scrolling alone does not zoom', async ({ page }) => {
  const board = page.locator('.board')
  const before = await box(board)
  await board.evaluate((el) => {
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }))
    for (const [type, scale] of [
      ['gesturestart', 1],
      ['gesturechange', 1.25],
      ['gesturechange', 1.5],
      ['gestureend', 1.5],
    ] as const) {
      const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale, clientY: 500 })
      el.dispatchEvent(e)
    }
  })
  await expect.poll(async () => (await box(board)).height).toBeCloseTo((before.height - 20) * 1.5 + 20, 1)
  expect((await box(board)).width).toBe(before.width)
})

test('Monday can start an hour earlier in one connected Studio session', async ({ page }) => {
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Event title').fill('Studio session')
  await page.getByLabel('Last day').selectOption('5')
  await page.getByLabel('Start time').fill('14:15')
  await page.getByLabel('End time').fill('16:15')
  await page.getByText('Create event').click()
  const block = page.locator('.event').filter({ hasText: 'Studio session' })
  const initial = await box(block)
  const hour = await hourHeight(page)
  await page.mouse.move(initial.x + 70, initial.y + 3)
  await page.mouse.down()
  await page.mouse.move(initial.x + 70, initial.y + 3 - hour, { steps: 12 })
  await page.mouse.up()
  await expect(block).toHaveCount(1)
  await expect(block).toHaveAttribute('title', /Mon · 1:15 – 4:15 PM, Tue – Fri · 2:15 – 4:15 PM/)
  expect((await box(block)).y).toBeCloseTo(initial.y - hour, 0)
  expect((await box(block)).width).toBe(initial.width)
  await page.reload()
  await expect(block.locator('.band')).toHaveCount(2)
  const monday = await box(block.locator('.band').first())
  const rest = await box(block.locator('.band').last())
  expect(monday.y + hour).toBeCloseTo(rest.y, 0)
  expect(monday.y + monday.height).toBeCloseTo(rest.y + rest.height, 0)
  await block.locator('.band').last().click()
  await page.getByRole('button', { name: 'Mon', exact: true }).click()
  await expect(page.getByLabel('Start time')).toHaveValue('13:15')
  await page.getByText('Use default times for Mon').click()
  await page.getByText('Save changes').click()
  await expect(block.locator('.band')).toHaveCount(0)
  await page.getByText('Undo').click()
  await expect(block.locator('.band')).toHaveCount(2)
})

test('Archery wraps Tuesday to Sunday, keeping Monday free and both pieces linked', async ({ page }) => {
  await page.getByRole('button', { name: 'New event' }).click()
  await page.getByLabel('Event title').fill('Archery')
  await page.getByRole('dialog').getByRole('button', { name: 'Health' }).click()
  await page.getByLabel('First day').selectOption('2')
  await page.getByLabel('Last day').selectOption('0')
  await page.getByLabel('Start time').fill('12:15')
  await page.getByLabel('End time').fill('14:15')
  await page.getByText('Create event').click()
  await page.reload()
  await page.getByRole('checkbox', { name: 'Work', exact: true }).click()
  const archery = page.locator('.event').filter({ hasText: 'Archery' })
  await expect(archery.first()).toHaveAttribute('title', /Tue – Sun · 12:15 – 2:15 PM/)
  await expect(archery).toHaveCount(1)
  await page.getByLabel('Settings').click()
  await page.getByLabel('Week starts on').selectOption('0')
  await page.getByLabel('Close').click()
  await expect(archery).toHaveCount(2)
  const board = await box(page.locator('.board'))
  const sun = archery.first()
  const sat = archery.last()
  expect((await box(sun)).x).toBeCloseTo(board.x, 0)
  const right = await box(sat)
  expect(right.x + right.width).toBeCloseTo(board.x + board.width, 0)
  await expect(sun).toHaveCSS('border-top-left-radius', '0px')
  await expect(sat).toHaveCSS('border-top-right-radius', '0px')
  await expect(sun.locator('strong')).toBeHidden()
  await expect(sun.locator('svg')).toHaveCount(0)
  await expect(sat.locator('svg')).toHaveCount(0)
  const monday = await box(page.locator('.column').nth(1))
  for (const segment of await archery.all()) {
    const b = await box(segment)
    expect(b.x + b.width <= monday.x || b.x >= monday.x + monday.width).toBeTruthy()
  }
  await archery.first().click()
  await expect(page.getByLabel('First day')).toHaveValue('2')
  await expect(page.getByLabel('Last day')).toHaveValue('0')
  await page.getByLabel('Delete event').click()
  await expect(archery).toHaveCount(0)
  await page.getByText('Undo').click()
  await expect(archery.first()).toBeVisible()
})

test('time totals count wrapped days and custom hours and merge overlapping bookings', async ({ page }) => {
  await page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem('tempo-plans-v1')!)
    const data = library.plans[0].data
    data.events = [
      { id: 'a', day: 2, days: 5, title: 'Archery', calendar: 'health', start: 735, end: 855, icon: '' },
      {
        id: 'b',
        day: 1,
        days: 4,
        title: 'Studio session',
        calendar: 'work',
        start: 855,
        end: 975,
        icon: '',
        overrides: { 0: { start: 795, end: 975 } },
      },
      {
        id: 'c',
        day: 1,
        days: 0,
        title: 'Radio check',
        calendar: 'personal',
        start: 885,
        end: 915,
        icon: '',
      },
      {
        id: 'd',
        day: 1,
        days: 0,
        title: 'Radio check',
        calendar: 'personal',
        start: 960,
        end: 990,
        icon: '',
      },
    ]
    localStorage.setItem('tempo-plans-v1', JSON.stringify(library))
  })
  await page.reload()
  await page.getByRole('checkbox', { name: 'Health' }).click()
  await expect(page.locator('.week-balance')).toHaveText('23h 15m planned · 81h 45m free')
  await page.getByRole('button', { name: 'Time totals' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /Business days/ })).toContainText('19h 15m55h 45m')
  await expect(dialog.getByRole('button', { name: /Weekend/ })).toContainText('4h26h')
  await expect(dialog.getByText(/Events overlap/)).toBeVisible()
  await dialog.locator('summary').filter({ hasText: 'Health' }).click()
  await expect(dialog.locator('.activity').filter({ hasText: 'Archery' })).toHaveText('Archery12h')
  await dialog.getByRole('button', { name: /Weekend/ }).click()
  await expect(dialog.locator('.balance')).toHaveText('4h planned26h free')
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.locator('.weekday').first().click()
  await expect(dialog.locator('.balance')).toHaveText('3h 15m planned11h 45m free')
  await dialog.locator('summary').filter({ hasText: 'Free time' }).click()
  await expect(dialog.locator('.free-times .activity')).toHaveCount(2)
  await expect(dialog.locator('.free-times .activity').first()).toContainText('7:00 AM – 1:15 PM')
  await expect(dialog.locator('.free-times .activity').last()).toContainText('4:30 – 10:00 PM')
})

test('totals update on resize and undo and show 105 free hours when empty', async ({ page }) => {
  await drag(
    page,
    page.locator('.event').filter({ hasText: 'Trail walk' }).locator('.resize'),
    0,
    (await hourHeight(page)) / 4,
  )
  await expect(page.locator('.week-balance')).toContainText('3h 15m planned')
  await page.getByText('Undo').click()
  await expect(page.locator('.week-balance')).toContainText('3h planned')
  await page.getByLabel('Settings').click()
  await page.getByText('Delete all events').click()
  await page.getByText('Confirm deleting all events').click()
  await expect(page.locator('.week-balance')).toHaveText('0h planned · 105h free')
})

test('rhythms migrate the existing schedule, copy independently, and remember the selection', async ({
  page,
}) => {
  await page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem('tempo-plans-v1')!)
    localStorage.setItem('tempo-planner-v1', JSON.stringify(library.plans[0].data))
    localStorage.removeItem('tempo-plans-v1')
  })
  await page.reload()
  await expect(page.locator('.event')).toHaveCount(3)
  const chooser = page.locator('.plan-title')
  await chooser.click()
  await page.getByText('Save as new rhythm').click()
  await page.getByLabel('Rhythm name').fill('weekly rhythm ')
  await expect(page.getByRole('button', { name: 'Save rhythm' })).toHaveJSProperty('disabled', true)
  await page.getByLabel('Rhythm name').fill('Summer')
  await page.getByRole('button', { name: 'Save rhythm' }).click()
  await page.getByRole('checkbox', { name: 'Health' }).click()
  await page.locator('.event').filter({ hasText: 'Proofreading' }).click()
  await page.getByLabel('Delete event').click()
  await page.reload()
  await expect(chooser).toHaveText('Summer')
  await expect(page.locator('.event')).toHaveCount(1)
  await chooser.click()
  await page.locator('.choose-plan').filter({ hasText: 'Weekly rhythm' }).click()
  await expect(page.locator('.event')).toHaveCount(3)
  await expect(page.getByRole('checkbox', { name: 'Health' })).toBeChecked()
  await expect(page.locator('.week-balance')).toContainText('3h planned')
})
test('new blank rhythm, rename, remove, and undo', async ({ page }) => {
  const chooser = page.locator('.plan-title')
  await chooser.click()
  await page.getByText('New blank rhythm').click()
  await page.getByLabel('Rhythm name').fill('Test plan')
  await page.getByRole('button', { name: 'Save rhythm' }).click()
  await expect(page.locator('.event')).toHaveCount(0)
  await chooser.click()
  await page.getByLabel('Rename Test plan').click()
  await page.getByLabel('Rhythm name').fill('Travel')
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await expect(chooser).toHaveText('Travel')
  await chooser.click()
  await page.getByLabel('Delete Travel').click()
  await page.getByRole('button', { name: 'Delete rhythm' }).click()
  await expect(chooser).toHaveText('Weekly rhythm')
  await expect(page.locator('.event')).toHaveCount(3)
  await page.getByText('Undo').click()
  await expect(chooser).toHaveText('Travel')
  await expect(page.locator('.event')).toHaveCount(0)
})

test('multiple categories preserve the main color and count time once', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  const event = page.locator('.event').filter({ hasText: 'Trail walk' })
  const background = await event.evaluate((el) => getComputedStyle(el).backgroundColor)
  await event.click()
  await dialog.getByRole('checkbox', { name: 'Social' }).click()
  await dialog.getByRole('checkbox', { name: 'Personal' }).click()
  await dialog.getByText('Save changes').click()
  await page.reload()
  await expect(event.locator('.extra-dots i')).toHaveCount(2)
  await expect(event).toHaveCSS('background-color', background)
  await page.getByRole('checkbox', { name: 'Health' }).click()
  await page.getByRole('checkbox', { name: 'Social' }).click()
  await expect(event).toBeVisible()
  await drag(page, event, 0, (await hourHeight(page)) / 4)
  await expect(page.getByRole('checkbox', { name: 'Health' })).not.toBeChecked()
  await page.getByRole('checkbox', { name: 'Personal' }).click()
  await expect(event).toHaveCount(0)
  await page.getByLabel('Time totals', { exact: true }).click()
  await expect(dialog.locator('.secondary-note')).toContainText('1h with a secondary focus')
  for (const category of ['Social', 'Personal']) {
    const row = dialog.locator('summary').filter({ hasText: category })
    await expect(row.locator('.main-time')).toHaveText('–')
    await expect(row.locator('.secondary-time')).toHaveText('1h')
  }
  const health = dialog.locator('summary').filter({ hasText: 'Health' })
  await expect(health.locator('.main-time')).toHaveText('1h')
  await expect(health.locator('.secondary-time')).toHaveText('–')
  await expect(dialog.locator('.balance')).toHaveText('3h planned102h free')
  await dialog.getByLabel('Close').click()
  await page.getByLabel('Search events').click()
  await page.getByPlaceholder('Search titles, notes, and categories').fill('Social')
  await dialog.locator('.results button').click()
  await expect(event).toBeVisible()
  await event.click()
  await dialog.getByRole('button', { name: 'Social' }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Health' })).toBeChecked()
  await dialog.getByRole('checkbox', { name: 'Personal' }).click()
  await dialog.getByText('Save changes').click()
  await expect(event).toHaveAttribute('title', /Social, Health$/)
  await expect(event).not.toHaveCSS('background-color', background)
})
test('deleting the main category promotes an extra and undo restores both', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  const event = page.locator('.event').filter({ hasText: 'Trail walk' })
  await event.click()
  await dialog.getByRole('checkbox', { name: 'Social' }).click()
  await dialog.getByText('Save changes').click()
  await page.getByLabel('Edit Health').click()
  await dialog.getByLabel('Remove category').click()
  await dialog.getByText('Remove category', { exact: true }).click()
  await expect(event).toHaveAttribute('title', / · Social$/)
  await expect(event.locator('.extra-dots')).toHaveCount(0)
  await page.getByText('Undo').click()
  await expect(event).toHaveAttribute('title', /Health, Social$/)
})

async function startWeek(page: Page, day: string) {
  await page.getByLabel('Settings').click()
  await page.getByLabel('Week starts on').selectOption({ label: day })
  await page.getByLabel('Close').click()
}

test('all-week events always start in the first column and custom hours stay on the right day', async ({
  page,
}) => {
  await page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem('tempo-plans-v1')!)
    library.plans[0].data.events.push({
      id: 'all',
      title: 'Sketchbook',
      day: 2,
      days: 6,
      start: 1050,
      end: 1080,
      calendar: 'personal',
      icon: '',
    })
    localStorage.setItem('tempo-plans-v1', JSON.stringify(library))
  })
  await page.reload()
  const sketch = page.locator('.event').filter({ hasText: 'Sketchbook' })
  await expect(sketch).toHaveCount(1)
  await expect(sketch).toHaveAttribute('title', /Mon – Sun/)
  const board = await box(page.locator('.board'))
  expect((await box(sketch)).x).toBeCloseTo(board.x + 4, 0)
  expect((await box(sketch)).width).toBeCloseTo(board.width - 8, 0)
  await startWeek(page, 'Thursday')
  await page.reload()
  await expect(page.locator('.weekday > span')).toHaveText(['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'])
  await expect(sketch).toHaveCount(1)
  await expect(sketch).toHaveAttribute('title', /Thu – Wed/)
  await sketch.click()
  await expect(page.getByLabel('First day')).toHaveValue('4')
  await expect(page.getByLabel('Last day')).toHaveValue('3')
  await page.getByRole('button', { name: 'Sun', exact: true }).click()
  await page.getByLabel('Start time').fill('17:15')
  await page.getByText('Save changes').click()
  await startWeek(page, 'Saturday')
  await page.reload()
  await expect(sketch).toHaveAttribute('title', /Sat · 5:30 – 6:00 PM, Sun · 5:15 – 6:00 PM, Mon – Fri/)
  await page.locator('.weekday').nth(1).click()
  await expect(page.getByRole('dialog').locator('h3')).toHaveText('Sunday')
  await expect(page.locator('.balance')).toHaveText('45m planned14h 15m free')
  await expect(page.locator('.period.first-day')).toContainText('Sat')
})

test('creating and dragging across Sunday uses the selected week order', async ({ page }) => {
  await startWeek(page, 'Saturday')
  await page.getByRole('button', { name: 'New event' }).click()
  await expect(page.getByLabel('First day')).toHaveValue('6')
  await expect(page.getByLabel('Last day').locator('option')).toHaveText([
    'Sat',
    'Sun',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
  ])
  await page.getByLabel('Close').click()
  const col = await box(page.locator('.column').first())
  await page.mouse.click(col.x + col.width * 1.5, col.y + 30)
  await expect(page.getByLabel('First day')).toHaveValue('0')
  await page.getByLabel('Close').click()
  const run = page.locator('.event').filter({ hasText: 'Trail walk' })
  await drag(page, run, -col.width, 33)
  await expect(run).toHaveAttribute('title', /Sun · 8:00 – 9:00 AM/)
  await drag(page, run.locator('.extend'), 2 * col.width, 0)
  await page.reload()
  await expect(run).toHaveAttribute('title', /Sun – Tue · 8:00 – 9:00 AM/)
  await expect(page.locator('.weekday').first()).toContainText('Sat')
  await expect(page.locator('.weekday').nth(1)).toContainText('Sun1h · 14h free')
})

test('day hours clip visible time and totals without changing saved events', async ({ page }) => {
  await page.getByLabel('Settings').click()
  const start = page.getByLabel('Day starts at'),
    end = page.getByLabel('Day ends at')
  await expect(start).toHaveValue('420')
  await expect(end).toHaveValue('1320')
  await start.selectOption('510')
  await end.selectOption('615')
  await expect(end.locator('option[value="510"]')).toHaveJSProperty('disabled', true)
  await page.getByLabel('Close').click()
  await page.reload()
  await expect(page.locator('.times div')).toHaveText(['8:30 AM', '9 AM', '10 AM', '10:15 AM'])
  await expect(page.locator('.week-balance')).toHaveText('1h planned · 11h 15m free')
  const run = page.locator('.event').filter({ hasText: 'Trail walk' })
  expect((await box(run)).y).toBeCloseTo((await box(page.locator('.board'))).y + 12, 0)
  await run.click()
  await expect(page.getByLabel('Start time')).toHaveValue('08:00')
  await page.getByLabel('Close').click()
  await page.getByLabel('Settings').click()
  await start.selectOption('570')
  await page.getByLabel('Close').click()
  await expect(run).toHaveCount(0)
  await page.getByLabel('Search events').click()
  await page.locator('.results button').filter({ hasText: 'Trail walk' }).click()
  await expect(page.getByLabel('Start time')).toHaveValue('08:00')
  await page.getByLabel('Close').click()
  await page.getByLabel('Settings').click()
  await start.selectOption('360')
  await end.selectOption('1320')
  await page.getByLabel('Close').click()
  await expect(run).toContainText('8:00 – 9:00 AM')
  await expect(page.locator('.week-balance')).toHaveText('3h planned · 109h free')
})

test('a late day allows events ending at midnight', async ({ page }) => {
  await page.getByLabel('Settings').click()
  await page.getByLabel('Day ends at').selectOption('1440')
  await page.getByLabel('Day starts at').selectOption('1395')
  await page.getByLabel('Close').click()
  await page.getByLabel('New event').click()
  await expect(page.getByLabel('Start time')).toHaveValue('23:15')
  await expect(page.getByLabel('End time')).toHaveValue('00:00')
  await page.getByLabel('Event title').fill('Wind down')
  await page.getByText('Create event').click()
  await page.reload()
  await expect(page.locator('.event')).toContainText('11:15 PM – 12:00 AM')
  await expect(page.locator('.week-balance')).toHaveText('45m planned · 4h 30m free')
})

test('save theme downloads the same CSS used for the planner', async ({ page }) => {
  await page.getByLabel('Settings').click()
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Save theme' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('amber-dusk.css')
  expect(await file.failure()).toBeNull()
  const css = await (await page.request.get('/amber-dusk.css')).text()
  expect(css).toContain('--brand: #ffbc58')
  expect(css).toContain('data:image/svg+xml')
  await expect(page.locator('.scenery')).toHaveCSS('background-image', /linear-gradient/)
})

test('Social shows dedicated time and archery opportunities separately for each period', async ({ page }) => {
  await page.evaluate(() => {
    const library = JSON.parse(localStorage.getItem('tempo-plans-v1')!)
    const data = library.plans[0].data
    data.events = [
      {
        id: 'run',
        day: 5,
        days: 1,
        start: 735,
        end: 855,
        calendar: 'health',
        extraCategories: ['social'],
        title: 'Archery',
        icon: '',
        overrides: { 1: { start: 795, end: 855 } },
      },
      { id: 'meal', day: 6, days: 0, start: 885, end: 915, calendar: 'social', title: 'Potluck', icon: '' },
      {
        id: 'call',
        day: 5,
        days: 0,
        start: 825,
        end: 885,
        calendar: 'work',
        extraCategories: ['personal'],
        title: 'Radio check',
        icon: '',
      },
    ]
    localStorage.setItem('tempo-plans-v1', JSON.stringify(library))
  })
  await page.reload()
  await page.getByLabel('Time totals', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  const social = dialog.locator('summary').filter({ hasText: 'Social' })
  await expect(social.locator('.main-time')).toHaveText('30m')
  await expect(social.locator('.secondary-time')).toHaveText('3h')
  await expect(dialog.locator('.secondary-note b')).toHaveText('3h 30m')
  await expect(dialog.locator('.balance')).toHaveText('4h planned101h free')
  await social.click()
  const archery = dialog.locator('.activity:visible').filter({ hasText: 'Archery' })
  await expect(archery.locator('.main-time')).toHaveText('–')
  await expect(archery.locator('.secondary-time')).toHaveText('3h')
  await dialog.getByRole('button', { name: /Business days/ }).click()
  await expect(social.locator('.main-time')).toHaveText('–')
  await expect(social.locator('.secondary-time')).toHaveText('2h')
  for (const name of [/Weekend/, /^Sat/]) {
    await dialog.getByRole('button', { name }).click()
    await expect(social.locator('.main-time')).toHaveText('30m')
    await expect(social.locator('.secondary-time')).toHaveText('1h')
    await expect(dialog.locator('.secondary-note b')).toHaveText('1h')
  }
  await dialog.getByRole('button', { name: /^Sun/ }).click()
  await expect(dialog.locator('.focus-labels')).toHaveCount(0)
})

test('the full day fits on load and after resizing, with 10px at both ends', async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [1360, 735],
    [390, 844],
    [1024, 540],
  ]) {
    await page.setViewportSize({ width, height })
    const scroll = page.locator('.scroll')
    const first = page.locator('.times div').first()
    const last = page.locator('.times div').last()
    const center = async (el: Locator) => {
      const b = await box(el)
      return b.y + b.height / 2
    }
    const gap = async () => {
      const viewport = await box(scroll)
      return viewport.y + viewport.height - (await center(last))
    }
    await expect.poll(gap).toBeCloseTo(10, 0)
    const header = await box(page.locator('.week-head'))
    expect((await center(first)) - header.y - header.height).toBeCloseTo(10, 0)
    expect(await scroll.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  }
})

test('Control Z and Command Z undo multiple changes after dismissing the toast', async ({ page }) => {
  const event = page.locator('.event').filter({ hasText: 'Trail walk' })
  const width = (await box(page.locator('.column').first())).width
  await drag(page, event, width, 0)
  await event.click()
  await page.getByLabel('Delete event').click()
  await page.getByLabel('Dismiss').click()
  await page.keyboard.press('Control+z')
  await expect(event).toHaveAttribute('title', /Tue · 8:00/)
  await page.keyboard.press('Meta+z')
  await expect(event).toHaveAttribute('title', /Mon · 8:00/)
  await page.keyboard.press('Meta+Shift+z')
  await expect(event).toHaveAttribute('title', /Tue · 8:00/)
  await page.reload()
  await expect(event).toHaveAttribute('title', /Tue · 8:00/)
})

test('drag follows the pointer immediately and pulls toward the new day', async ({ page }) => {
  const event = page.locator('.event').filter({ hasText: 'Trail walk' })
  const b = await box(event)
  const width = (await box(page.locator('.column').first())).width
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 2, y + 2)
  const moving = page.locator('.drag-preview .moving')
  await expect(moving).toBeVisible()
  expect((await box(moving)).x).toBeCloseTo(b.x + 2, 0)
  expect((await box(moving)).y).toBeCloseTo(b.y + 2, 0)
  await page.mouse.move(x + width * 0.6, y + 12)
  await expect(page.locator('.drag-status')).toContainText('Tue')
  expect((await box(moving)).x - b.x - width * 0.6).toBeCloseTo(4, 0)
  await page.mouse.up()
  await expect(event).toHaveAttribute('title', /Tue · 8:00/)
})

test('both day handles follow the pointer before snapping on release', async ({ page }) => {
  const event = page.locator('.event').filter({ hasText: 'Trail walk' })
  const base = await box(event)
  const col = (await box(page.locator('.column').first())).width
  const right = await box(event.locator('.extend'))
  const x = right.x + right.width / 2,
    y = right.y + right.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  const preview = page.locator('.event.moving')
  for (const dx of [3, 25, 64, 96]) {
    await page.mouse.move(x + dx, y + 5)
    await expect
      .poll(async () => (await box(preview)).width)
      .toBeCloseTo(base.width + (dx === 3 ? 3 * (1 - 0.55 * 0.75) : dx), 0)
    expect((await box(preview)).x).toBeCloseTo(base.x, 0)
    expect((await box(preview)).y).toBeCloseTo(base.y, 0)
  }
  await page.mouse.up()
  await expect(event).toHaveAttribute('title', /Mon – Tue · 8:00/)
  expect((await box(event)).width).toBeCloseTo(base.width + col, 0)
  const left = await box(event.locator('.extend.left'))
  await page.mouse.move(left.x + left.width / 2, y)
  await page.mouse.down()
  for (const dx of [29, 72, 114]) {
    await page.mouse.move(left.x + left.width / 2 + dx, y)
    await expect.poll(async () => (await box(preview)).x).toBeCloseTo(base.x + dx, 0)
    expect((await box(preview)).width).toBeCloseTo(base.width + col - dx, 0)
  }
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect((await box(event)).width).toBeCloseTo(base.width + col, 0)
})
