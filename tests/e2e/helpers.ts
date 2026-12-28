import {expect, test as base, type Page} from '@playwright/test';
import {PrismaClient} from '@prisma/client';

export const prisma = new PrismaClient();

/** Starts every test with an empty database. */
export const test = base.extend<{emptyDatabase: void}>({
  emptyDatabase: [
    async ({}, use) => {
      await prisma.user.deleteMany();
      await prisma.errorReport.deleteMany();
      await use();
    },
    {auto: true},
  ],
});
export {expect};

/** Signs in and waits until the device's time zone is saved. */
export async function signIn(page: Page): Promise<string> {
  await page.goto('/login');
  await page.getByRole('button', {name: 'Sign in to your board'}).click();
  await expect(page.getByRole('heading', {name: 'Board'})).toBeVisible();
  await expect
    .poll(async () => (await prisma.user.findFirst())?.timeZone)
    .toBeTruthy();
  return (await prisma.user.findFirstOrThrow()).id;
}

export async function addTask(page: Page, sentence: string) {
  await page.getByLabel('Tell Priora').fill(sentence);
  await page.getByRole('button', {name: 'Add', exact: true}).click();
  await expect(page.locator('#add-message')).toContainText('Added');
}

export function card(page: Page, title: string) {
  return page.getByRole('article').filter({hasText: title});
}

export function column(page: Page, name: string) {
  return page
    .locator('main section')
    .filter({has: page.getByRole('heading', {name, exact: true})});
}
