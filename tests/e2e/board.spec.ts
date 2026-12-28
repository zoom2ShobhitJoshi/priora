import {addTask, card, column, expect, prisma, signIn, test} from './helpers';

test('asks a visitor to sign in', async ({page}) => {
  await page.goto('/board');
  await expect(page).toHaveURL(/\/login/);
});

test('adds a task that is still there after a reload', async ({page}) => {
  await signIn(page);
  await addTask(page, 'ship the invoice high');
  await page.reload();
  await expect(card(page, 'Ship the invoice')).toContainText('High');
});

test('finishes a task and shows it in the history', async ({page}) => {
  await signIn(page);
  await addTask(page, 'water the plants');
  await card(page, 'Water the plants')
    .getByRole('button', {name: 'Mark complete'})
    .click();
  await expect(
    column(page, 'Completed').getByText('Water the plants'),
  ).toBeVisible();
  await page.goto('/history');
  await expect(page.getByText('Water the plants', {exact: true})).toBeVisible();
});

test('drags a card to another column', async ({page}) => {
  // Wide enough for the columns to stand side by side.
  await page.setViewportSize({width: 1280, height: 900});
  await signIn(page);
  await addTask(page, 'read the contract');
  const from = await card(page, 'Read the contract')
    .getByRole('button', {name: 'Drag task'})
    .boundingBox();
  const to = await column(page, 'In Progress').boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + 120, {steps: 15});
  await page.mouse.up();
  await expect(
    column(page, 'In Progress').getByText('Read the contract'),
  ).toBeVisible();
  await expect
    .poll(async () => (await prisma.task.findFirst())?.status)
    .toBe('IN_PROGRESS');
});

test('renames a task, and deletes it only after a full hold', async ({page}) => {
  await signIn(page);
  await addTask(page, 'call bob');
  await page.getByRole('heading', {name: 'Call bob'}).click();
  await page.getByRole('button', {name: 'Rename'}).click();
  await page.getByRole('textbox', {name: /title/i}).fill('Call Alice');
  await page.getByRole('button', {name: 'Save title'}).click();
  await expect(page.getByRole('heading', {name: 'Call Alice'})).toBeVisible();

  const remove = page.getByRole('button', {name: 'Hold to delete: Call Alice'});
  await remove.click();
  await expect(page.getByText('Keep holding to delete.')).toBeVisible();
  await remove.hover();
  await page.mouse.down();
  await expect(card(page, 'Call Alice')).toHaveCount(0);
  await page.mouse.up();
  expect(await prisma.task.count()).toBe(0);
});

test('alerts once when a reminder is due', async ({page}) => {
  const userId = await signIn(page);
  await prisma.task.create({
    data: {
      userId,
      title: 'Take the medicine',
      rank: 0,
      reminderAt: new Date(Date.now() + 4_000),
    },
  });
  await page.reload();
  await expect(page.getByText('Open notifications')).toBeVisible();
  await page.getByRole('link', {name: 'Open notifications'}).click();
  await expect(page.getByText('Reminder, unread')).toHaveCount(1);
  expect(await prisma.notification.count()).toBe(1);
});
