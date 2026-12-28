import type {Prisma} from '@prisma/client';
import {reasonOf, recordCalendarFailure} from '@/lib/calendar/failures';
import {
  accessTokenFrom,
  CalendarAccessError,
  calendarExists,
  createCalendar,
  isTemporary,
  listEvents,
  removeCalendar,
  removeEvent,
  saveEvent,
  type CalendarEvent,
} from '@/lib/calendar/google';
import {
  eventIdFor,
  movedInCalendar,
  planCalendar,
  type CalendarLinkRow,
  type CalendarStep,
} from '@/lib/calendar/plan';
import {seal, unseal} from '@/lib/calendar/secret';
import {ACTIVE_STATUSES} from '@/lib/constants';
import {prisma} from '@/lib/db';
import {timeZoneOf} from '@/lib/user-account';

/** One run stops starting new work here, well before its turn is given away. */
const RUN_MS = 40_000;
const TURN_MS = 90_000;
/** Waits before trying again, for a person who closes Priora straight after. */
const RETRY_MS = [2_000, 6_000, 15_000];
/** How often a waiting run looks whether it is its turn. */
const TURN_CHECK_MS = 2_000;
/** A due reminder waits this long at most to hear whether it was moved. */
const MOVE_CHECK_MS = 4_000;
/** People synced at the same time in the daily run. */
const AT_ONCE = 5;

export type CalendarStatus = 'off' | 'on' | 'reconnect';

export type SyncResult = {
  /** `busy`: not known, as another run is on it or the database did not answer. */
  status: CalendarStatus | 'late' | 'busy';
  /** A reminder moved because its event was moved in Google Calendar. */
  boardChanged: boolean;
  /** Changes made in Google Calendar were looked for, and taken in. */
  pulled: boolean;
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
    console.error(`[calendar] status was not read: ${reasonOf(error)}`);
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
    : await createCalendar(tokens.accessToken, await timeZoneOf(userId));
  const refreshToken = seal(tokens.refreshToken);
  await prisma.$transaction([
    // First, so a run on the old connection stops before it writes a link.
    prisma.calendarConnection.upsert({
      where: {userId},
      create: {userId, calendarId, refreshToken},
      update: {
        calendarId,
        refreshToken,
        needsReconnect: false,
        syncingUntil: null,
        syncAgain: false,
      },
    }),
    // A new calendar starts empty, so every task has to be added again.
    ...(keep ? [] : [prisma.calendarLink.deleteMany({where: {userId}})]),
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
    console.error(`[calendar] old calendar was not removed: ${reasonOf(error)}`);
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
    await recordCalendarFailure(userId, 'disconnect', error);
    return 'retry';
  }
  // The key is forgotten and not revoked: revoking ends all of Priora's access
  // to that Google account, and another Priora account may be using it.
  await prisma.$transaction([
    prisma.calendarConnection.deleteMany({where: {userId}}),
    prisma.calendarLink.deleteMany({where: {userId}}),
  ]);
  return removed ? 'removed' : 'left';
}

type SyncOptions = {
  /** Also bring in events moved or deleted in Google Calendar. */
  pull?: boolean;
  /** Wait for its turn, and try again when Google does not answer. */
  retry?: boolean;
  /** When to stop starting new work, in ms since 1970. */
  stopAt?: number;
};

type Run = {
  userId: string;
  calendarId: string;
  /** The sealed key. It differs for every connection, so it tells them apart. */
  sealed: string;
  token: () => Promise<string>;
  stopAt: number;
};

/** The person disconnected or connected again, so this run has to stop. */
class ReplacedError extends Error {}

/**
 * Makes the calendar match the board. It compares the two each time, so a
 * change that Google missed is picked up by the next run.
 */
export async function syncCalendar(
  userId: string,
  options: SyncOptions = {},
): Promise<SyncResult> {
  let boardChanged = false;
  let pulled = false;
  const result = (status: SyncResult['status']): SyncResult => ({
    status,
    boardChanged,
    pulled,
  });
  const stopAt = Math.min(Date.now() + RUN_MS, options.stopAt ?? Infinity);
  let connection;
  try {
    connection = await prisma.calendarConnection.findUnique({where: {userId}});
  } catch (error) {
    // It may be somebody who never connected, so do not call it late.
    console.error(`[calendar] connection was not read: ${reasonOf(error)}`);
    return result('busy');
  }
  if (!connection) {
    return result('off');
  }
  if (connection.needsReconnect) {
    return result('reconnect');
  }
  const run = runFor(connection, stopAt);
  let held = false;
  try {
    held = await takeTurn(run, options.retry ?? false);
    if (!held) {
      return result('busy');
    }
    const waits = options.retry ? [...RETRY_MS] : [];
    let pull = options.pull ?? false;
    for (;;) {
      await prisma.calendarConnection.updateMany({
        where: ownedBy(run),
        data: {syncAgain: false},
      });
      try {
        const pass = await onePass(run, pull);
        boardChanged ||= pass.boardChanged;
        pulled ||= pull;
        pull = false;
        if (!pass.finished) {
          return result('late');
        }
        const ended = await prisma.calendarConnection.updateMany({
          where: {...ownedBy(run), syncAgain: false},
          data: {
            syncingUntil: null,
            ...(pass.refused ? {} : {syncedAt: new Date()}),
          },
        });
        held = ended.count === 0;
        if (!held || Date.now() > run.stopAt) {
          return result(held || pass.refused ? 'late' : 'on');
        }
      } catch (error) {
        const wait = waits.shift();
        if (
          error instanceof ReplacedError ||
          !isTemporary(error) ||
          wait === undefined ||
          Date.now() + wait > run.stopAt
        ) {
          throw error;
        }
        await sleep(wait);
      }
    }
  } catch (error) {
    if (error instanceof ReplacedError) {
      return result('busy');
    }
    await recordCalendarFailure(userId, 'sync', error);
    if (error instanceof CalendarAccessError) {
      const marked = await prisma.calendarConnection.updateMany({
        where: ownedBy(run),
        data: {needsReconnect: true},
      });
      return result(marked.count > 0 ? 'reconnect' : 'busy');
    }
    return result('late');
  } finally {
    if (held) {
      await prisma.calendarConnection.updateMany({
        where: ownedBy(run),
        data: {syncingUntil: null},
      });
    }
  }
}

/**
 * Brings in a new time for these tasks, so that a due reminder does not fire
 * at its old one. When Google is slow the reminder fires anyway.
 */
export async function checkForMoves(userId: string, taskIds: string[]) {
  const check = async () => {
    const links = await prisma.calendarLink.findMany({
      where: {userId, taskId: {in: taskIds}},
    });
    const connection =
      links.length > 0 &&
      (await prisma.calendarConnection.findUnique({where: {userId}}));
    if (!connection || connection.needsReconnect) {
      return;
    }
    const run = runFor(connection, Date.now() + MOVE_CHECK_MS);
    const events = await listEvents(await run.token(), run.calendarId);
    await takeCalendarChanges(run, links, byId(events));
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    check().catch((error) =>
      console.error(`[calendar] moves were not checked: ${reasonOf(error)}`),
    ),
    new Promise((resolve) => {
      timer = setTimeout(resolve, MOVE_CHECK_MS);
    }),
  ]);
  clearTimeout(timer);
}

/** Marks tasks whose event was deleted in Google Calendar. */
export async function withDeletedEvents<T extends {id: string}>(
  userId: string,
  tasks: T[],
): Promise<(T & {eventDeleted: boolean})[]> {
  const links = await prisma.calendarLink
    .findMany({where: {userId, eventDeleted: true}, select: {taskId: true}})
    .catch((error) => {
      // The board matters more than this note.
      console.error(`[calendar] notes were not read: ${reasonOf(error)}`);
      return [];
    });
  const deleted = new Set(links.map((link) => link.taskId));
  return tasks.map((task) => ({...task, eventDeleted: deleted.has(task.id)}));
}

function runFor(connection: Saved & {userId: string}, stopAt: number): Run {
  return {
    userId: connection.userId,
    calendarId: connection.calendarId,
    sealed: connection.refreshToken,
    token: tokenSource(connection.refreshToken),
    stopAt,
  };
}

function ownedBy(run: Run) {
  return {userId: run.userId, refreshToken: run.sealed};
}

/** Holds the connection still while writing, and stops a replaced run. */
function whileConnected<T>(
  run: Run,
  write: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const {count} = await tx.calendarConnection.updateMany({
      where: ownedBy(run),
      data: {updatedAt: new Date()},
    });
    if (count === 0) {
      throw new ReplacedError();
    }
    return write(tx);
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Two runs at once could leave an older time in the calendar. A run that waits
 * gets its own turn, so a change is not lost when the run before it fails.
 */
async function takeTurn(run: Run, wait: boolean): Promise<boolean> {
  await prisma.calendarConnection.updateMany({
    where: ownedBy(run),
    data: {syncAgain: true},
  });
  for (;;) {
    const now = Date.now();
    const taken = await prisma.calendarConnection.updateMany({
      where: {
        ...ownedBy(run),
        OR: [{syncingUntil: null}, {syncingUntil: {lt: new Date(now)}}],
      },
      data: {syncingUntil: new Date(now + TURN_MS)},
    });
    if (taken.count > 0) {
      return true;
    }
    if (!wait || now + TURN_CHECK_MS > run.stopAt) {
      return false;
    }
    await sleep(TURN_CHECK_MS);
  }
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

type Pass = {
  /** False when time ran out. The next run carries on. */
  finished: boolean;
  /** Google turned at least one event down. The others still went through. */
  refused: boolean;
  boardChanged: boolean;
};

async function onePass(run: Run, pull: boolean): Promise<Pass> {
  const {userId, calendarId, token, stopAt} = run;
  // Before reading the tasks, so a later change counts as newer.
  const startedAt = new Date();
  let {steps, links, refused} = await compare(userId);
  let events = new Map<string, CalendarEvent>();
  let boardChanged = false;
  // An event about to be changed may have been moved in Google Calendar since
  // the last look. Bring that in first, or the old time would overwrite it.
  if (
    links.size > 0 &&
    (pull ||
      steps.some((step) => step.kind === 'save' && links.has(step.taskId)))
  ) {
    events = byId(await listEvents(await token(), calendarId));
    boardChanged = await takeCalendarChanges(run, [...links.values()], events);
    if (boardChanged) {
      ({steps, links, refused} = await compare(userId));
    }
  }
  const pass: Pass = {finished: true, refused, boardChanged};
  if (steps.length === 0) {
    return pass;
  }
  const accessToken = await token();
  for (const step of steps) {
    if (Date.now() > stopAt) {
      return {...pass, finished: false};
    }
    const link = links.get(step.taskId);
    try {
      if (step.kind === 'remove') {
        await removeEvent(accessToken, calendarId, step.taskId);
      } else {
        await expectEvent(run, step);
        const existing = link && events.get(eventIdFor(step.taskId));
        await saveEvent(accessToken, calendarId, step, existing);
      }
    } catch (error) {
      if (
        error instanceof ReplacedError ||
        error instanceof CalendarAccessError ||
        isTemporary(error)
      ) {
        throw error;
      }
      // Only this event is the problem, so the ones after it still go.
      await recordCalendarFailure(userId, 'event', error);
      await whileConnected(run, (tx) =>
        tx.calendarLink.updateMany({
          where: {taskId: step.taskId, userId},
          // Google kept the event as it was.
          data: {refusedAt: startedAt, sent: link?.sent ?? false},
        }),
      );
      pass.refused = true;
      continue;
    }
    await remember(run, step);
  }
  return pass;
}

function byId(events: CalendarEvent[]): Map<string, CalendarEvent> {
  return new Map(events.map((event) => [event.id, event]));
}

async function compare(userId: string) {
  const [tasks, links] = await Promise.all([
    activeTasks(userId),
    prisma.calendarLink.findMany({where: {userId}}),
  ]);
  const now = new Date();
  const steps = planCalendar(tasks, links, now);
  const all = links.map((link) => ({...link, refusedAt: null}));
  return {
    steps,
    links: new Map(links.map((link) => [link.taskId, link])),
    /** Some changes are held back because Google turned them down. */
    refused: planCalendar(tasks, all, now).length > steps.length,
  };
}

type SaveStep = Extract<CalendarStep, {kind: 'save'}>;

/**
 * Written before the event is sent. If Google's answer is lost, the event may
 * exist, and this is what gets it removed when the task goes.
 */
async function expectEvent(run: Run, step: SaveStep) {
  const {taskId, title, reminderAt} = step;
  await whileConnected(run, (tx) =>
    tx.calendarLink.upsert({
      where: {taskId},
      create: {taskId, userId: run.userId, title, reminderAt, sent: false},
      update: {sent: false},
    }),
  );
}

async function remember(run: Run, step: CalendarStep) {
  const {userId} = run;
  const {taskId} = step;
  await whileConnected(run, async (tx) => {
    if (step.kind === 'remove') {
      await tx.calendarLink.deleteMany({where: {taskId, userId}});
      return;
    }
    const {title, reminderAt} = step;
    await tx.calendarLink.updateMany({
      where: {taskId, userId},
      data: {
        title,
        reminderAt,
        sent: true,
        eventDeleted: false,
        refusedAt: null,
      },
    });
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
        console.error(`[calendar] daily run: ${reasonOf(error)}`);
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
    select: {
      id: true,
      title: true,
      status: true,
      reminderAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Brings in what the person did in Google Calendar. `links` must be read before
 * `events`, or a time Priora just sent could look like a move back.
 */
async function takeCalendarChanges(
  run: Run,
  links: CalendarLinkRow[],
  events: Map<string, CalendarEvent>,
): Promise<boolean> {
  const {userId} = run;
  const tasks = new Map(
    (await activeTasks(userId)).map((task) => [task.id, task]),
  );
  let changed = false;
  for (const link of links) {
    const task = tasks.get(link.taskId);
    if (!task || !link.sent) {
      continue;
    }
    const event = events.get(eventIdFor(link.taskId));
    const reminderAt = movedInCalendar(task, link, event?.start ?? null);
    const eventDeleted = !event;
    if (!reminderAt && eventDeleted === link.eventDeleted) {
      continue;
    }
    changed =
      (await whileConnected(run, async (tx) => {
        const shown = await tx.calendarLink.updateMany({
          // Only if nothing was sent since `links` was read.
          where: {
            taskId: link.taskId,
            userId,
            reminderAt: link.reminderAt,
            sent: true,
          },
          data: {eventDeleted, ...(reminderAt ? {reminderAt} : {})},
        });
        if (shown.count === 0 || !reminderAt) {
          return shown.count > 0;
        }
        const moved = await tx.task.updateMany({
          where: {id: link.taskId, userId, reminderAt: link.reminderAt},
          data: {reminderAt, reminderFiredAt: null},
        });
        return moved.count > 0;
      })) || changed;
  }
  return changed;
}
