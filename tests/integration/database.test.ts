import {afterAll, beforeEach, describe, expect, it} from 'vitest';
import {prisma} from '@/lib/db';
import {deleteAccount} from '@/lib/delete-account';
import {processDueReminders} from '@/lib/notifications';
import {createTask, listHistoryPage, setTaskReminder} from '@/lib/tasks';
import {withinLimit} from '@/lib/usage';

const newUser = (name: string, timeZone?: string) =>
  prisma.user.create({
    data: {name, email: `${name}@example.test`, timeZone},
  });

beforeEach(async () => {
  await prisma.user.deleteMany();
  await prisma.verificationToken.deleteMany();
});
afterAll(() => prisma.$disconnect());

/** Every table that can hold something about a person, filled in. */
async function fillAccount(name: string) {
  const user = await newUser(name, 'Europe/Paris');
  const userId = user.id;
  const now = new Date();
  const task = await prisma.task.create({
    data: {userId, title: `${name} task`, rank: 0, reminderAt: now},
  });
  await prisma.account.create({
    data: {
      userId,
      type: 'oidc',
      provider: 'google',
      providerAccountId: `${name}-google`,
      access_token: `${name}-token`,
    },
  });
  await prisma.session.create({
    data: {userId, sessionToken: `${name}-session`, expires: now},
  });
  await prisma.verificationToken.create({
    data: {identifier: user.email!, token: `${name}-verify`, expires: now},
  });
  await prisma.notification.create({
    data: {userId, taskId: task.id, title: 'Reminder', body: task.title},
  });
  await prisma.speechFailure.create({
    data: {userId, reason: 'not-allowed', screen: 'board', browser: 'x'},
  });
  // Not a real key, so Priora cannot reach Google with it.
  await prisma.calendarConnection.create({
    data: {userId, refreshToken: 'unreadable', calendarId: `${name}-calendar`},
  });
  await prisma.calendarLink.create({
    data: {userId, taskId: task.id, title: task.title, reminderAt: now},
  });
  await prisma.calendarFailure.create({
    data: {userId, reason: 'sync: test', lastAt: now},
  });
  await prisma.usage.create({
    data: {userId, kind: 'ai-day', windowStart: now},
  });
  return user;
}

/** Tables with a row that mentions any of these words, in any column. */
async function tablesMentioning(...words: string[]): Promise<string[]> {
  const tables = await prisma.$queryRaw<{name: string}[]>`
    SELECT table_name::text AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name NOT LIKE '\_prisma%'
  `;
  const found: string[] = [];
  for (const {name} of tables) {
    const rows = await prisma.$queryRawUnsafe<unknown[]>(
      `SELECT 1 FROM "${name}" AS t WHERE t::text LIKE ANY($1::text[]) LIMIT 1`,
      words.map((word) => `%${word}%`),
    );
    if (rows.length > 0) {
      found.push(name);
    }
  }
  return found.sort();
}

describe('deleting an account', () => {
  it('leaves no trace of the person and touches nobody else', async () => {
    const ana = await fillAccount('ana');
    const ben = await fillAccount('ben');
    const before = await tablesMentioning(ben.id, 'ben');
    // All tables except the error reports, which name nobody.
    expect(before).toHaveLength(11);
    expect(await tablesMentioning(ana.id, 'ana')).toEqual(before);

    expect(await deleteAccount(ana.id)).toBe('calendar-left');

    expect(await tablesMentioning(ana.id, 'ana')).toEqual([]);
    expect(await tablesMentioning(ben.id, 'ben')).toEqual(before);
  });

  it('can be asked for twice', async () => {
    const user = await newUser('ana');
    expect(await deleteAccount(user.id)).toBe('deleted');
    expect(await deleteAccount(user.id)).toBe('deleted');
  });
});

describe('history pages', () => {
  it('show every task once, even when all finished together', async () => {
    const {id: userId} = await newUser('ana');
    const other = await newUser('ben');
    const at = new Date('2026-12-01T10:00:00Z');
    const finished = (owner: string, count: number) =>
      Array.from({length: count}, (_, rank) => ({
        userId: owner,
        title: `Task ${rank}`,
        status: rank % 2 ? 'COMPLETED' : 'NOT_REQUIRED',
        rank,
        completedAt: at,
        updatedAt: at,
      }));
    await prisma.task.createMany({
      data: [...finished(userId, 60), ...finished(other.id, 5)],
    });
    await createTask(userId, {title: 'Still open'});

    const pages = [];
    for (const page of [1, 2, 3]) {
      pages.push(await listHistoryPage(userId, page));
    }
    expect(pages.map((page) => page.tasks.length)).toEqual([25, 25, 10]);
    const ids = pages.flatMap((page) => page.tasks.map((task) => task.id));
    expect(new Set(ids).size).toBe(60);
    expect(pages[0]).toMatchObject({page: 1, pages: 3, total: 60});
  });
});

describe('time zones', () => {
  it('save a reminder at the time on the person’s own clock', async () => {
    const input = {
      title: 'Call',
      reminderDate: '2027-01-15',
      reminderTime: '09:30',
    };
    const saved = async (name: string, zone?: string) => {
      const user = await newUser(name, zone);
      const task = await createTask(user.id, input);
      const moved = await setTaskReminder(user.id, task.id, '2027-07-15', '09:30');
      return [task.reminderAt, moved.reminderAt].map((at) => at?.toISOString());
    };
    expect(await saved('ana', 'America/New_York')).toEqual([
      '2027-01-15T14:30:00.000Z',
      '2027-07-15T13:30:00.000Z',
    ]);
    // Nobody has told the time zone yet, so it is India as before.
    expect(await saved('ben')).toEqual([
      '2027-01-15T04:00:00.000Z',
      '2027-07-15T04:00:00.000Z',
    ]);
  });
});

describe('things that happen at the same moment', () => {
  it('fire a reminder only once', async () => {
    const {id: userId} = await newUser('ana');
    await prisma.task.create({
      data: {userId, title: 'Due', rank: 0, reminderAt: new Date(Date.now() - 1)},
    });
    const sweeps = await Promise.all(
      Array.from({length: 5}, () => processDueReminders(new Date(), {userId})),
    );
    expect(sweeps.reduce((sum, sweep) => sum + sweep.created, 0)).toBe(1);
    expect(await prisma.notification.count({where: {userId}})).toBe(1);
  });

  it('never let more than the limit through', async () => {
    const {id: userId} = await newUser('ana');
    const now = new Date();
    // The first one makes the row that the others add to.
    const first = await withinLimit(userId, 'ai-minute', now);
    const rest = await Promise.all(
      Array.from({length: 29}, () => withinLimit(userId, 'ai-minute', now)),
    );
    expect([first, ...rest].filter(Boolean)).toHaveLength(20);
  });
});
