import {
  accessTokenFrom,
  CalendarAccessError,
  calendarExists,
  createCalendar,
  isTemporary,
  listEvents,
  removeCalendar,
  removeEvent,
  revokeToken,
  saveEvent,
  type CalendarEvent,
} from '@/lib/calendar/google';
import {
  eventIdFor,
  movedInCalendar,
  planCalendar,
  type CalendarStep,
} from '@/lib/calendar/plan';
import {seal, unseal} from '@/lib/calendar/secret';
import {ACTIVE_STATUSES} from '@/lib/constants';
import {prisma} from '@/lib/db';

/** One run stops starting new work here, well before its turn is given away. */
const RUN_MS = 40_000;
const TURN_MS = 90_000;
/** Waits before trying again, for a person who closes Priora straight after. */
const RETRY_MS = [2_000, 6_000, 15_000];
/** People synced at the same time in the daily run. */
const AT_ONCE = 5;

export type CalendarStatus = 'off' | 'on' | 'reconnect';

export type SyncResult = {
  /** `busy`: another run is working on it and will report. */
  status: CalendarStatus | 'late' | 'busy';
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

/** Returns false when an old calendar may remain that Priora cannot reach. */
export async function connectCalendar(
  userId: string,
  tokens: {accessToken: string; refreshToken: string},
): Promise<boolean> {
  const existing = await prisma.calendarConnection.findUnique({
    where: {userId},
  });
  const keep =
    existing && (await calendarExists(tokens.accessToken, existing.calendarId));
  // Another Google account was chosen, or the calendar was deleted. The old
  // one goes first, or both would alert.
  const cleared = !existing || keep || (await removeOldCalendar(existing));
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
  return cleared;
}

type Saved = {refreshToken: string; calendarId: string};

/** Throws when Google did not answer, so nothing is given up too early. */
async function removeOldCalendar(connection: Saved): Promise<boolean> {
  try {
    const token = await tokenSource(connection.refreshToken)();
    await removeCalendar(token, connection.calendarId);
    return true;
  } catch (error) {
    if (isTemporary(error)) {
      throw error;
    }
    console.error('Calendar was not removed', errorName(error));
    return false;
  }
}

/**
 * `left`: Priora has no access any more, so the calendar may remain.
 * `retry`: Google did not answer, so the connection is kept to try again.
 */
export type DisconnectResult = 'removed' | 'left' | 'retry';

export async function disconnectCalendar(
  userId: string,
): Promise<DisconnectResult> {
  const connection = await prisma.calendarConnection.findUnique({
    where: {userId},
  });
  if (!connection) {
    return 'removed';
  }
  let removed: boolean;
  try {
    removed = await removeOldCalendar(connection);
  } catch (error) {
    console.error('Calendar was not disconnected', errorName(error));
    return 'retry';
  }
  const refreshToken = unseal(connection.refreshToken);
  if (refreshToken) {
    await revokeToken(refreshToken).catch((error) =>
      console.error('Calendar access was not revoked', errorName(error)),
    );
  }
  await prisma.$transaction([
    prisma.calendarLink.deleteMany({where: {userId}}),
    prisma.calendarConnection.deleteMany({where: {userId}}),
  ]);
  return removed ? 'removed' : 'left';
}

type SyncOptions = {
  /** Also bring in events moved in Google Calendar. */
  pull?: boolean;
  /** Try again within this run when Google does not answer. */
  retry?: boolean;
  /** When to stop starting new work, in ms since 1970. */
  stopAt?: number;
};

/**
 * Makes the calendar match the board. It compares the two each time, so a
 * change that Google missed is picked up by the next run.
 */
export async function syncCalendar(
  userId: string,
  options: SyncOptions = {},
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
      return {status: 'busy', boardChanged};
    }
    const run: Run = {
      userId,
      calendarId: connection.calendarId,
      token: tokenSource(connection.refreshToken),
      stopAt: Math.min(Date.now() + RUN_MS, options.stopAt ?? Infinity),
    };
    const waits = options.retry ? [...RETRY_MS] : [];
    let pull = options.pull ?? false;
    for (;;) {
      await prisma.calendarConnection.updateMany({
        where: {userId},
        data: {syncAgain: false},
      });
      try {
        const pass = await onePass(run, pull);
        boardChanged ||= pass.boardChanged;
        pull = false;
        if (!pass.finished) {
          return {status: 'late', boardChanged};
        }
        const ended = await prisma.calendarConnection.updateMany({
          where: {userId, syncAgain: false},
          data: {syncingUntil: null},
        });
        held = ended.count === 0;
        if (!held || Date.now() > run.stopAt) {
          return {status: held || pass.refused ? 'late' : 'on', boardChanged};
        }
      } catch (error) {
        const wait = waits.shift();
        if (
          !isTemporary(error) ||
          wait === undefined ||
          Date.now() + wait > run.stopAt
        ) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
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

type Run = {
  userId: string;
  calendarId: string;
  token: () => Promise<string>;
  stopAt: number;
};

type Pass = {
  /** False when time ran out. The next run carries on. */
  finished: boolean;
  /** Google turned at least one event down. The others still went through. */
  refused: boolean;
  boardChanged: boolean;
};

async function onePass(run: Run, pull: boolean): Promise<Pass> {
  const {userId, calendarId, token, stopAt} = run;
  let {steps, linked} = await compare(userId);
  let events = new Map<string, CalendarEvent>();
  let boardChanged = false;
  // An event about to be changed may have been moved in Google Calendar since
  // the last look. Bring that in first, or the old time would overwrite it.
  if (
    linked.size > 0 &&
    (pull ||
      steps.some((step) => step.kind === 'save' && linked.has(step.taskId)))
  ) {
    const list = await listEvents(await token(), calendarId);
    events = new Map(list.map((event) => [event.id, event]));
    boardChanged = await takeMovedEvents(userId, events);
    if (boardChanged) {
      ({steps, linked} = await compare(userId));
    }
  }
  const pass: Pass = {finished: true, refused: false, boardChanged};
  if (steps.length === 0) {
    return pass;
  }
  const accessToken = await token();
  for (const step of steps) {
    if (Date.now() > stopAt) {
      return {...pass, finished: false};
    }
    try {
      if (step.kind === 'remove') {
        await removeEvent(accessToken, calendarId, step.taskId);
      } else {
        const existing = linked.has(step.taskId)
          ? events.get(eventIdFor(step.taskId))
          : undefined;
        await saveEvent(accessToken, calendarId, step, existing);
      }
    } catch (error) {
      if (error instanceof CalendarAccessError || isTemporary(error)) {
        throw error;
      }
      // Only this event is the problem, so the ones after it still go.
      console.error('Calendar event was refused', errorName(error));
      pass.refused = true;
      continue;
    }
    await remember(userId, step);
  }
  return pass;
}

async function compare(userId: string) {
  const [tasks, links] = await Promise.all([
    activeTasks(userId),
    prisma.calendarLink.findMany({where: {userId}}),
  ]);
  return {
    steps: planCalendar(tasks, links, new Date()),
    linked: new Set(links.map((link) => link.taskId)),
  };
}

async function remember(userId: string, step: CalendarStep) {
  const {taskId} = step;
  if (step.kind === 'remove') {
    await prisma.calendarLink.deleteMany({where: {taskId, userId}});
    return;
  }
  const {title, reminderAt} = step;
  await prisma.calendarLink.upsert({
    where: {taskId},
    create: {taskId, userId, title, reminderAt},
    update: {title, reminderAt},
  });
}

/**
 * The daily run, for changes Google missed while nobody had Priora open. All
 * people share one deadline, so nobody is cut off half way.
 */
export async function syncAllCalendars(stopAt: number): Promise<number> {
  const waiting = await prisma.calendarConnection.findMany({
    where: {needsReconnect: false},
    // Whoever was missed last time goes first.
    orderBy: {updatedAt: 'asc'},
    select: {userId: true},
  });
  let synced = 0;
  const worker = async () => {
    while (Date.now() < stopAt) {
      const next = waiting.shift();
      if (!next) {
        return;
      }
      try {
        await syncCalendar(next.userId, {pull: true, stopAt});
        synced += 1;
      } catch (error) {
        console.error('Calendar was not updated', errorName(error));
      }
    }
  };
  await Promise.all(Array.from({length: AT_ONCE}, worker));
  return synced;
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

async function takeMovedEvents(
  userId: string,
  events: Map<string, CalendarEvent>,
): Promise<boolean> {
  const links = await prisma.calendarLink.findMany({where: {userId}});
  const tasks = new Map(
    (await activeTasks(userId)).map((task) => [task.id, task]),
  );
  let moved = false;
  for (const link of links) {
    const task = tasks.get(link.taskId);
    const start = events.get(eventIdFor(link.taskId))?.start ?? null;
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
