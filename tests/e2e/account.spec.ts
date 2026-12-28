import {addTask, card, expect, prisma, signIn, test} from './helpers';

test.describe('in New York', () => {
  test.use({timezoneId: 'America/New_York'});

  test('uses the time zone of the device until another is chosen', async ({
    page,
  }) => {
    await signIn(page);
    await addTask(page, 'call the bank tomorrow at 5 pm');
    await expect(card(page, 'Call the bank')).toContainText(/5:00 PM E[SD]T/);
    const {reminderAt} = await prisma.task.findFirstOrThrow();
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
    });
    expect(clock.format(reminderAt!)).toBe('17:00');

    await page.goto('/settings');
    const zone = page.getByLabel('Time zone');
    await expect(zone).toHaveValue('America/New_York');
    await zone.selectOption('Asia/Tokyo');
    await expect(page.getByText('Saved. All dates now use')).toBeVisible();

    // The same moment, on the clocks of Tokyo.
    await page.goto('/board');
    await expect(card(page, 'Call the bank')).toContainText('GMT+9');
    const after = await prisma.task.findFirstOrThrow();
    expect(after.reminderAt).toEqual(reminderAt);
  });
});

test('pages through a long history', async ({page}) => {
  const userId = await signIn(page);
  await prisma.task.createMany({
    data: Array.from({length: 51}, (_, i) => ({
      userId,
      title: `Finished ${i + 1}.`,
      status: 'COMPLETED',
      rank: i,
      completedAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    })),
  });
  await page.goto('/history');
  const items = page.locator('main li');
  await expect(items).toHaveCount(25);
  await expect(items.first()).toContainText('Finished 51.');
  await expect(page.getByRole('link', {name: 'Newer'})).toHaveCount(0);

  await page.getByRole('link', {name: 'Older'}).click();
  await expect(page.getByText('Page 2 of 3')).toBeVisible();
  await page.getByRole('link', {name: 'Older'}).click();
  await expect(items).toHaveCount(1);
  await expect(page.getByRole('link', {name: 'Older'})).toHaveCount(0);

  // The last page disappears with its only task.
  await page.getByRole('button', {name: 'Hold to delete: Finished 1.'}).hover();
  await page.mouse.down();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await page.mouse.up();
});

test('deletes the account, all its data and its other sessions', async ({
  page,
  browser,
}) => {
  const userId = await signIn(page);
  await addTask(page, 'a private task tomorrow at 5 pm');
  const other = await prisma.user.create({
    data: {
      email: 'somebody@else.test',
      tasks: {create: {title: 'Not yours', rank: 0}},
    },
  });
  const phone = await (await browser.newContext()).newPage();
  await phone.goto('/login');
  await phone.getByRole('button', {name: 'Sign in to your board'}).click();
  await expect(card(phone, 'A private task')).toBeVisible();

  await page.goto('/settings');
  await page.getByRole('button', {name: 'Delete account'}).click();
  await page.getByRole('button', {name: 'Delete everything'}).click();
  await expect(page.getByText('Type DELETE in the box')).toBeVisible();
  expect(await prisma.user.count({where: {id: userId}})).toBe(1);

  await page.getByLabel('Type DELETE to confirm').fill('delete');
  await page.getByRole('button', {name: 'Delete everything'}).click();
  await expect(page).toHaveURL(/\/login\?account=deleted$/);
  await expect(
    page.getByText('Your account and everything in it have been deleted.'),
  ).toBeVisible();
  expect(await prisma.user.count({where: {id: userId}})).toBe(0);
  expect(await prisma.task.findMany({select: {userId: true}})).toEqual([
    {userId: other.id},
  ]);

  await page.goto('/board');
  await expect(page).toHaveURL(/\/login/);
  await phone.reload();
  await expect(phone).toHaveURL(/\/login/);
  await phone.context().close();
});
