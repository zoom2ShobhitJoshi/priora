import {expect, prisma, signIn, test} from './helpers';

const PAGES = [
  '/board',
  '/upcoming',
  '/history',
  '/notifications',
  '/settings',
  '/install',
  '/about',
  '/privacy',
];

test('every page fits a small phone', async ({page}) => {
  await page.setViewportSize({width: 320, height: 640});
  const userId = await signIn(page);
  await prisma.task.createMany({
    data: Array.from({length: 60}, (_, rank) => ({
      userId,
      title: `Averyveryverylongwordthatdoesnotfitonasmallphone ${rank}`,
      status: rank < 5 ? 'TODO' : 'COMPLETED',
      reminderAt: rank < 5 ? new Date(Date.now() + 86_400_000) : null,
      completedAt: rank < 5 ? null : new Date(),
      rank,
    })),
  });
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole('heading', {level: 1})).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, path).toBeLessThanOrEqual(320);
  }
  // Nothing broke in the browser or on the server meanwhile.
  expect(await prisma.errorReport.findMany()).toEqual([]);
});

test('sends the protective headers', async ({request}) => {
  const headers = (await request.get('/login')).headers();
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
});
