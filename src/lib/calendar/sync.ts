import {
  accessTokenFrom,
  CalendarAccessError,
  calendarExists,
  createCalendar,
  listEvents,
  removeCalendar,
  removeEvent,
  revokeToken,
  saveEvent,
} from '@/lib/calendar/google';
import {eventIdFor, movedInCalendar, planCalendar} from '@/lib/calendar/plan';
import {seal, unseal} from '@/lib/calendar/secret';
import {ACTIVE_STATUSES} from '@/lib/constants';
import {prisma} from '@/lib/db';

/** One run stops starting new work here, well before its turn is given away. */
const RUN_MS = 40_000;
const TURN_MS = 90_000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type CalendarStatus = 'off' | 'on' | 'reconnect';

export type SyncResult = {
  status: CalendarStatus | 'late';
  /** A reminder moved because its event was moved in Google Calendar. */
  boardChanged: boolean;
};

export async function calendarStatus(userId: string): Promise<CalendarStatus> {
  try {
    const connection = await prisma.calendarConnection.findUnique({
      where: {userId},
      select: {needsReconnect: true},
    });
    if (!connection) {
      return 'off';
    }
    return connection.needsReconnect ? 'reconnect' : 'on';
  } catch (error) {
    console.error('Calendar status was not read', errorName(error));
    return 'off';
  }
}

export async function connectCalendar(
  userId: string,
  tokens: {accessToken: string; refreshToken: string},
) {
  const existing = await prisma.calendarConnection.findUnique({
    where: {userId},
  });
  const keep =
    existing && (await calendarExists(tokens.accessToken, existing.calendarId));
  const calendarId = keep
    ? existing.calendarId
    : await createCalendar(tokens.accessToken);
  const refreshToken = seal(tokens.refreshToken);
  await prisma.$transaction([
    // A new calendar starts empty, so every task has to be added again.
    ...(keep ? [] : [prisma.calendarLink.deleteMany({where: {userId}})]),
    prisma.calendarConnection.upsert({
      where: {userId},
      create: {userId, calendarId, refreshToken},
      update: {calendarId, refreshToken, needsReconnect: false},
    }),
  ]);
}

/** Returns false when Google could not be told, so the calendar may remain. */
export async function disconnectCalendar(userId: string): Promise<boolean> {
  const connection = await prisma.calendarConnection.findUnique({
    where: {userId},
  });
  if (!connection) {
    return true;
  }
  let removed = false;
  const refreshToken = unseal(connection.refreshToken);
  if (refreshToken) {
    try {
      const token = await accessTokenFrom(refreshToken);
      await removeCalendar(token, connection.calendarId);
      removed = true;
      await revokeToken(refreshToken);
    } catch (error) {
      console.error('Calendar was not removed', errorName(error));
    }
  }
  await prisma.$transaction([
    prisma.calendarLink.deleteMany({where: {userId}}),
    prisma.calendarConnection.deleteMany({where: {userId}}),
  ]);
  return removed;
}

/**
 * Makes the calendar match the board. It compares the two each time, so a
 * change that Google missed is picked up by the next run.
 */
export async function syncCalendar(
  userId: string,
  options: {pull?: boolean} = {},
): Promise<SyncResult> {
  let boardChanged = false;
  let held = false;
  try {
    const connection = await prisma.calendarConnection.findUnique({
      where: {userId},
    });
    if (!connection) {
      return {status: 'off', boardChanged};
    }
    if (connection.needsReconnect) {
      return {status: 'reconnect', boardChanged};
    }
    held = await takeTurn(userId);
    if (!held) {
      // The run in progress looks at the board again before it finishes.
      return {status: 'on', boardChanged};
    }
    const {calendarId} = connection;
    const stopAt = Date.now() + RUN_MS;
    const token = tokenSource(connection.refreshToken);
    if (options.pull) {
      boardChanged = await pullMovedEvents(userId, calendarId, token);
    }
    let finished = false;
    while (!finished) {
      await prisma.calendarConnection.updateMany({
        where: {userId},
        data: {syncAgain: false},
      });
      if (!(await pushChanges(userId, calendarId, token, stopAt))) {
        return {status: 'late', boardChanged};
      }
      const ended = await prisma.calendarConnection.updateMany({
        where: {userId, syncAgain: false},
        data: {syncingUntil: null},
      });
      finished = ended.count > 0 || Date.now() > stopAt;
      held = ended.count === 0;
    }
    return {status: 'on', boardChanged};
  } catch (error) {
    console.error('Calendar was not updated', errorName(error));
    if (error instanceof CalendarAccessError) {
      await prisma.calendarConnection.updateMany({
        where: {userId},
        data: {needsReconnect: true},
      });
      return {status: 'reconnect', boardChanged};
    }
    return {status: 'late', boardChanged};
  } finally {
    if (held) {
      await prisma.calendarConnection.updateMany({
        where: {userId},
        data: {syncingUntil: null},
      });
    }
  }
}

/** Two runs at once could leave an older time in the calendar. */
async function takeTurn(userId: string): Promise<boolean> {
  await prisma.calendarConnection.updateMany({
    where: {userId},
    data: {syncAgain: true},
  });
  const now = Date.now();
  const taken = await prisma.calendarConnection.updateMany({
    where: {
      userId,
      OR: [{syncingUntil: null}, {syncingUntil: {lt: new Date(now)}}],
    },
    data: {syncingUntil: new Date(now + TURN_MS)},
  });
  return taken.count > 0;
}

function tokenSource(sealed: string): () => Promise<string> {
  let accessToken: string | null = null;
  return async () => {
    if (!accessToken) {
      const refreshToken = unseal(sealed);
      if (!refreshToken) {
        throw new CalendarAccessError('The saved connection is unreadable');
      }
      accessToken = await accessTokenFrom(refreshToken);
    }
    return accessToken;
  };
}

/** Returns false when it ran out of time. The next run carries on. */
async function pushChanges(
  userId: string,
  calendarId: string,
  token: () => Promise<string>,
  stopAt: number,
): Promise<boolean> {
  const [tasks, links] = await Promise.all([
    activeTasks(userId),
    prisma.calendarLink.findMany({where: {userId}}),
  ]);
  for (const step of planCalendar(tasks, links, new Date())) {
    if (Date.now() > stopAt) {
      return false;
    }
    if (step.kind === 'remove') {
      await removeEvent(await token(), calendarId, step.taskId);
      await prisma.calendarLink.deleteMany({
        where: {taskId: step.taskId, userId},
      });
      continue;
    }
    await saveEvent(await token(), calendarId, step);
    const {taskId, title, reminderAt} = step;
    await prisma.calendarLink.upsert({
      where: {taskId},
      create: {taskId, userId, title, reminderAt},
      update: {title, reminderAt},
    });
  }
  return true;
}

/** The daily run, for changes Google missed while nobody had Priora open. */
export async function syncAllCalendars(): Promise<number> {
  const connections = await prisma.calendarConnection.findMany({
    where: {needsReconnect: false},
    orderBy: {updatedAt: 'asc'},
    select: {userId: true},
  });
  for (const {userId} of connections) {
    await syncCalendar(userId, {pull: true});
  }
  return connections.length;
}

function activeTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      userId,
      status: {in: ACTIVE_STATUSES},
      reminderAt: {not: null},
    },
    orderBy: {reminderAt: 'asc'},
    select: {id: true, title: true, status: true, reminderAt: true},
  });
}

async function pullMovedEvents(
  userId: string,
  calendarId: string,
  token: () => Promise<string>,
): Promise<boolean> {
  const links = await prisma.calendarLink.findMany({where: {userId}});
  if (links.length === 0) {
    return false;
  }
  const events = new Map(
    (
      await listEvents(
        await token(),
        calendarId,
        new Date(Date.now() - DAY_MS),
      )
    ).map((event) => [event.id, event.start]),
  );
  const tasks = new Map(
    (await activeTasks(userId)).map((task) => [task.id, task]),
  );
  let moved = false;
  for (const link of links) {
    const task = tasks.get(link.taskId);
    const start = events.get(eventIdFor(link.taskId)) ?? null;
    const reminderAt = task && movedInCalendar(task, link, start);
    if (!reminderAt) {
      continue;
    }
    const [changed] = await prisma.$transaction([
      prisma.task.updateMany({
        where: {id: link.taskId, userId, reminderAt: link.reminderAt},
        data: {reminderAt, reminderFiredAt: null},
      }),
      prisma.calendarLink.updateMany({
        where: {taskId: link.taskId, userId},
        data: {reminderAt},
      }),
    ]);
    moved ||= changed.count > 0;
  }
  return moved;
}

function errorName(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : 'unknown';
}
