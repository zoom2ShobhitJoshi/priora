import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {eventIdFor} from './plan';
import {
  checkForMoves,
  connectCalendar,
  disconnectCalendar,
  syncAllCalendars,
  syncCalendar,
  withDeletedEvents,
} from './sync';

type Row = Record<string, unknown>;

/** Just enough of a database for the calls the sync makes. */
const db = vi.hoisted(() => {
  const value = (v: unknown) => (v instanceof Date ? v.getTime() : v);
  const matches = (row: Row, where: Row): boolean =>
    Object.entries(where).every(([key, want]) => {
      if (key === 'OR') {
        return (want as Row[]).some((part) => matches(row, part));
      }
      const have = value(row[key]) ?? null;
      if (want && typeof want === 'object' && !(want instanceof Date)) {
        const test = want as {in?: unknown[]; not?: unknown; lt?: Date};
        if (test.in) return test.in.includes(have);
        if (test.lt) return have !== null && Number(have) < Number(test.lt);
        return have !== test.not;
      }
      return have === (value(want) ?? null);
    });
  const table = (key: string, defaults: Row = {}) => {
    const rows: Row[] = [];
    const find = (where: Row = {}) => rows.filter((row) => matches(row, where));
    return {
      rows,
      findUnique: async ({where}: {where: Row}) => {
        const [row] = find(where);
        return row ? {...row} : null;
      },
      findMany: async ({where}: {where: Row}) =>
        find(where).map((row) => ({...row})),
      updateMany: async ({where, data}: {where: Row; data: Row}) => {
        const hit = find(where);
        hit.forEach((row) => Object.assign(row, data));
        return {count: hit.length};
      },
      deleteMany: async ({where}: {where: Row}) => {
        const hit = find(where);
        hit.forEach((row) => rows.splice(rows.indexOf(row), 1));
        return {count: hit.length};
      },
      upsert: async (input: {where: Row; create: Row; update: Row}) => {
        const id = input.where[key];
        const [row] = find(
          id && typeof id === 'object' ? (id as Row) : {[key]: id},
        );
        if (row) Object.assign(row, input.update);
        else rows.push({...defaults, ...input.create});
      },
    };
  };
  const tables = {
    task: table('id'),
    calendarConnection: table('userId', {
      needsReconnect: false,
      syncAgain: false,
    }),
    calendarLink: table('taskId', {eventDeleted: false, refusedAt: null}),
    calendarFailure: table('userId_reason'),
    user: table('id'),
  };
  return {
    ...tables,
    $transaction: (
      work: Promise<unknown>[] | ((tx: typeof tables) => Promise<unknown>),
    ) => (Array.isArray(work) ? Promise.all(work) : work(tables)),
  };
});
vi.mock('@/lib/db', () => ({prisma: db}));

type Time = {dateTime?: string; date?: string | null};
type GoogleEvent = Row & {summary: string; start: Time; end: Time};

/** A stand-in for Google. Each account sees only its own calendars. */
const google = {
  calendars: new Map<string, {owner: string; events: Map<string, GoogleEvent>}>(),
  /** Lets a test answer a request itself. */
  answer: null as null | ((method: string, path: string, body: string) => Response | null),
  made: 0,
};

const reply = (status: number, body: unknown = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), {status});
const refusal = (status: number, reason: string) =>
  reply(status, {error: {errors: [{reason}]}});

async function fakeFetch(input: string, init: RequestInit = {}) {
  const url = new URL(input);
  const method = init.method ?? 'GET';
  const body = String(init.body ?? '');
  const own = google.answer?.(method, url.pathname, body);
  if (own) return own;
  if (url.pathname === '/token') {
    const token = new URLSearchParams(body).get('refresh_token');
    return reply(200, {access_token: token});
  }
  const account = String(
    (init.headers as Record<string, string>).authorization,
  ).slice('Bearer '.length);
  const [id, , eventId] = url.pathname
    .replace('/calendar/v3/calendars', '')
    .split('/')
    .filter(Boolean);
  if (!id) {
    const made = `calendar${++google.made}`;
    google.calendars.set(made, {owner: account, events: new Map()});
    return reply(200, {id: made});
  }
  const calendar = google.calendars.get(id);
  if (calendar?.owner !== account) return reply(404);
  const {events} = calendar;
  if (url.pathname.endsWith(id)) {
    google.calendars.delete(id);
    return reply(204);
  }
  if (!eventId) {
    if (method === 'GET') return reply(200, {items: [...events.values()]});
    const event = JSON.parse(body);
    events.set(event.id, event);
    return reply(200);
  }
  const event = events.get(eventId);
  if (!event) return reply(404);
  if (method === 'DELETE') events.delete(eventId);
  if (method === 'PUT') events.set(eventId, JSON.parse(body));
  if (method === 'PATCH') Object.assign(event, JSON.parse(body));
  return reply(method === 'DELETE' ? 204 : 200);
}

const at = (hour: number) => new Date(Date.UTC(2026, 11, 28, hour));
const tokens = (account = 'me') => ({accessToken: account, refreshToken: account});

function addTask(id: string, hour: number, userId = 'u1') {
  const task = {
    id,
    userId,
    title: id,
    status: 'TODO',
    reminderAt: at(hour),
    updatedAt: new Date(),
  };
  db.task.rows.push(task);
  return task as Row & typeof task;
}
const events = (calendar = `calendar${google.made}`) =>
  google.calendars.get(calendar)!.events;
const eventOf = (taskId: string) => events().get(eventIdFor(taskId))!;
const move = (taskId: string, hour: number) =>
  Object.assign(eventOf(taskId), {
    start: {dateTime: at(hour).toISOString()},
    end: {dateTime: at(hour + 1).toISOString()},
  });

beforeEach(() => {
  vi.useFakeTimers({now: new Date('2026-12-27T06:00:00Z')});
  vi.stubEnv('AUTH_SECRET', 'test-secret');
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  [
    db.task,
    db.calendarConnection,
    db.calendarLink,
    db.calendarFailure,
  ].forEach((table) => (table.rows.length = 0));
  google.calendars.clear();
  google.answer = null;
  google.made = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('syncCalendar', () => {
  it('does nothing without a connection', async () => {
    addTask('rent', 4);
    expect((await syncCalendar('u1')).status).toBe('off');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('adds, updates and removes events, then leaves Google alone', async () => {
    const task = addTask('rent', 4);
    await connectCalendar('u1', tokens());
    expect((await syncCalendar('u1')).status).toBe('on');
    expect(eventOf('rent').reminders).toMatchObject({
      overrides: [{minutes: 10}, {minutes: 0}],
    });
    task.reminderAt = at(6);
    await syncCalendar('u1');
    expect(eventOf('rent').start.dateTime).toBe(at(6).toISOString());
    vi.mocked(fetch).mockClear();
    await syncCalendar('u1');
    expect(fetch).not.toHaveBeenCalled();
    task.status = 'COMPLETED';
    await syncCalendar('u1');
    expect(events().size).toBe(0);
  });

  it('keeps a move made in Google Calendar when the task is renamed', async () => {
    const task = addTask('dentist', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    move('dentist', 7);
    task.title = 'Dentist, 2nd floor';
    expect(await syncCalendar('u1')).toMatchObject({
      status: 'on',
      boardChanged: true,
    });
    expect(task.reminderAt).toEqual(at(7));
    expect(eventOf('dentist')).toMatchObject({
      summary: 'Dentist, 2nd floor',
      start: {dateTime: at(7).toISOString()},
    });
  });

  it('keeps what the person added to the event', async () => {
    const task = addTask('dentist', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    move('dentist', 4);
    Object.assign(eventOf('dentist'), {location: 'Clinic', reminders: 'mine'});
    task.reminderAt = at(9);
    await syncCalendar('u1');
    expect(eventOf('dentist')).toMatchObject({
      location: 'Clinic',
      reminders: 'mine',
      start: {dateTime: at(9).toISOString()},
      end: {dateTime: at(10).toISOString()},
    });
  });

  it('carries on past an event Google refuses', async () => {
    addTask('bad', 3);
    addTask('good', 4);
    await connectCalendar('u1', tokens());
    google.answer = (method, path, body) =>
      body.includes('"bad"') ? refusal(400, 'invalid') : null;
    expect((await syncCalendar('u1')).status).toBe('late');
    expect(eventOf('good')).toBeDefined();
  });

  it.each([
    ['an outage', () => reply(503)],
    ['too many requests', () => refusal(403, 'rateLimitExceeded')],
  ])('tries again after %s', async (_name, answer) => {
    addTask('bank', 4);
    await connectCalendar('u1', tokens());
    let failures = 2;
    google.answer = (_method, path) =>
      path !== '/token' && failures-- > 0 ? answer() : null;
    const run = syncCalendar('u1', {retry: true});
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await run).status).toBe('on');
    expect(eventOf('bank')).toBeDefined();
  });

  it('says it is late when Google stays down, and frees its turn', async () => {
    addTask('bank', 4);
    await connectCalendar('u1', tokens());
    google.answer = () => reply(503);
    const run = syncCalendar('u1', {retry: true});
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await run).status).toBe('late');
    google.answer = null;
    expect((await syncCalendar('u1')).status).toBe('on');
  });

  it('leaves a change made during a run to that run', async () => {
    const task = addTask('bank', 4);
    await connectCalendar('u1', tokens());
    let other: Promise<unknown> | undefined;
    google.answer = (method) => {
      if (method === 'POST' && !other && task.title === 'bank') {
        task.title = 'Call the bank';
        other = syncCalendar('u1');
      }
      return null;
    };
    await syncCalendar('u1');
    await other;
    expect(eventOf('bank').summary).toBe('Call the bank');
  });

  it('sends a task added during a run that then fails', async () => {
    addTask('one', 4);
    await connectCalendar('u1', tokens());
    let added: Promise<unknown> | undefined;
    google.answer = () => {
      if (added) return null;
      addTask('two', 5);
      added = syncCalendar('u1', {retry: true});
      return reply(503);
    };
    // The run from the page does not try again. The one after the change does.
    expect((await syncCalendar('u1')).status).toBe('late');
    await vi.advanceTimersByTimeAsync(10_000);
    await added;
    expect(events().size).toBe(2);
  });

  it('removes an event whose answer was lost when its task goes', async () => {
    addTask('ghost', 4);
    await connectCalendar('u1', tokens());
    google.answer = (method, _path, body) => {
      if (method !== 'POST' || !body.includes('"ghost"')) return null;
      const event = JSON.parse(body);
      events().set(event.id, event);
      throw new DOMException('No answer', 'TimeoutError');
    };
    expect((await syncCalendar('u1')).status).toBe('late');
    google.answer = null;
    db.task.rows.length = 0;
    await syncCalendar('u1');
    expect(events().size).toBe(0);
    expect(db.calendarLink.rows).toEqual([]);
  });

  it('reads every page before changing an event', async () => {
    const task = addTask('dentist', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    move('dentist', 7);
    Object.assign(eventOf('dentist'), {location: 'Clinic'});
    let first = true;
    google.answer = (method, path) => {
      if (method !== 'GET' || !path.endsWith('/events') || !first) return null;
      first = false;
      return reply(200, {items: [], nextPageToken: 'next'});
    };
    task.title = 'Dentist, 2nd floor';
    await syncCalendar('u1');
    expect(task.reminderAt).toEqual(at(7));
    expect(eventOf('dentist').location).toBe('Clinic');
  });

  it('does not keep sending an event Google refuses', async () => {
    const task = addTask('bad', 4);
    await connectCalendar('u1', tokens());
    google.answer = (_method, _path, body) =>
      body.includes('"bad"') ? refusal(400, 'invalid') : null;
    await syncCalendar('u1');
    vi.mocked(fetch).mockClear();
    expect((await syncCalendar('u1')).status).toBe('late');
    expect(fetch).not.toHaveBeenCalled();
    expect(db.calendarFailure.rows).toMatchObject([
      {userId: 'u1', reason: 'event: Google Calendar request failed: 400 invalid'},
    ]);
    vi.setSystemTime(Date.now() + 1000);
    Object.assign(task, {title: 'good', updatedAt: new Date()});
    expect((await syncCalendar('u1')).status).toBe('on');
    expect(eventOf('bad').summary).toBe('good');
  });

  it('notes an event deleted in Google Calendar and leaves the task', async () => {
    const task = addTask('gym', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    events().clear();
    expect(await syncCalendar('u1', {pull: true})).toMatchObject({
      status: 'on',
      boardChanged: true,
    });
    expect(await withDeletedEvents('u1', [{id: 'gym'}])).toEqual([
      {id: 'gym', eventDeleted: true},
    ]);
    expect(task.reminderAt).toEqual(at(4));
    task.title = 'Gym with a friend';
    await syncCalendar('u1');
    expect(events().size).toBe(0);
    task.reminderAt = at(6);
    await syncCalendar('u1');
    expect(eventOf('gym').start.dateTime).toBe(at(6).toISOString());
    expect(await withDeletedEvents('u1', [{id: 'gym'}])).toEqual([
      {id: 'gym', eventDeleted: false},
    ]);
  });

  it('says whether it looked for moves', async () => {
    addTask('bank', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    google.answer = () => reply(503);
    expect((await syncCalendar('u1', {pull: true})).pulled).toBe(false);
    google.answer = null;
    expect((await syncCalendar('u1', {pull: true})).pulled).toBe(true);
  });

  it('does not say late when the tables are missing', async () => {
    const missing = () => Promise.reject(new Error('no such table'));
    vi.spyOn(db.calendarConnection, 'findUnique').mockImplementation(missing);
    vi.spyOn(db.calendarLink, 'findMany').mockImplementation(missing);
    expect((await syncCalendar('u1')).status).toBe('busy');
    expect(await withDeletedEvents('u1', [{id: 'a'}])).toEqual([
      {id: 'a', eventDeleted: false},
    ]);
  });

  it('asks to reconnect when access was taken away', async () => {
    addTask('bank', 4);
    await connectCalendar('u1', tokens());
    google.answer = (_method, path) =>
      path === '/token' ? reply(400, {error: 'invalid_grant'}) : null;
    expect((await syncCalendar('u1', {retry: true})).status).toBe('reconnect');
  });
});

describe('checkForMoves', () => {
  it('takes in a move before a due reminder fires', async () => {
    const task = addTask('dentist', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    move('dentist', 7);
    await checkForMoves('u1', ['dentist']);
    expect(task.reminderAt).toEqual(at(7));
  });

  it('does not hold the reminder up when Google is slow', async () => {
    addTask('dentist', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    vi.mocked(fetch).mockImplementation(() => new Promise(() => {}));
    const done = vi.fn();
    void checkForMoves('u1', ['dentist']).then(done);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(done).toHaveBeenCalled();
  });

  it('asks Google nothing about a task it does not show', async () => {
    addTask('plain', 4);
    await checkForMoves('u1', ['plain']);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('connectCalendar', () => {
  it('is not marked broken by a run on the old connection', async () => {
    addTask('one', 4);
    await connectCalendar('u1', tokens('first'));
    let swapped = false;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (init?.method === 'PUT' && !swapped) {
        swapped = true;
        await disconnectCalendar('u1');
        await connectCalendar('u1', tokens('second'));
      }
      return fakeFetch(String(url), init);
    });
    expect((await syncCalendar('u1')).status).toBe('busy');
    expect(db.calendarConnection.rows[0].needsReconnect).toBe(false);
    expect((await syncCalendar('u1')).status).toBe('on');
    expect(eventOf('one')).toBeDefined();
  });

  it('uses the same calendar again', async () => {
    await connectCalendar('u1', tokens());
    expect(await connectCalendar('u1', tokens())).toBe(true);
    expect([...google.calendars.keys()]).toEqual(['calendar1']);
  });

  it('removes the old calendar when another account is chosen', async () => {
    addTask('bank', 4);
    await connectCalendar('u1', tokens('first'));
    await syncCalendar('u1');
    expect(await connectCalendar('u1', tokens('second'))).toBe(true);
    await syncCalendar('u1');
    expect([...google.calendars.keys()]).toEqual(['calendar2']);
    expect(eventOf('bank')).toBeDefined();
  });

  it('does not make a second calendar when Google is only busy', async () => {
    await connectCalendar('u1', tokens());
    google.answer = (method) =>
      method === 'GET' ? refusal(403, 'rateLimitExceeded') : null;
    await expect(connectCalendar('u1', tokens())).rejects.toThrow('403');
    expect(google.calendars.size).toBe(1);
  });

  it('says so when an old calendar may remain', async () => {
    await connectCalendar('u1', tokens('first'));
    google.answer = (_method, path, body) =>
      path === '/token' && body.includes('first')
        ? reply(400, {error: 'invalid_grant'})
        : null;
    expect(await connectCalendar('u1', tokens('second'))).toBe(false);
  });
});

describe('disconnectCalendar', () => {
  it('removes the calendar and everything stored for it', async () => {
    addTask('bank', 4);
    await connectCalendar('u1', tokens());
    await syncCalendar('u1');
    expect(await disconnectCalendar('u1')).toBe('removed');
    expect(google.calendars.size).toBe(0);
    expect(db.calendarConnection.rows).toEqual([]);
    expect(db.calendarLink.rows).toEqual([]);
    expect(db.task.rows).toHaveLength(1);
  });

  it('leaves access alone, as another account may use it', async () => {
    await connectCalendar('u1', tokens());
    await connectCalendar('u2', tokens());
    await disconnectCalendar('u1');
    const asked = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(asked.some((url) => url.includes('revoke'))).toBe(false);
    addTask('two', 4, 'u2');
    expect((await syncCalendar('u2')).status).toBe('on');
  });

  it('stays connected when Google does not answer', async () => {
    await connectCalendar('u1', tokens());
    google.answer = (method) => (method === 'DELETE' ? reply(503) : null);
    expect(await disconnectCalendar('u1')).toBe('retry');
    google.answer = null;
    expect(await disconnectCalendar('u1')).toBe('removed');
  });

  it('forgets the calendar when access is gone', async () => {
    await connectCalendar('u1', tokens());
    google.answer = (_method, path) =>
      path === '/token' ? reply(400, {error: 'invalid_grant'}) : null;
    expect(await disconnectCalendar('u1')).toBe('left');
    expect(db.calendarConnection.rows).toEqual([]);
  });
});

describe('syncAllCalendars', () => {
  it('syncs everyone, and starts nobody after the deadline', async () => {
    for (const userId of ['u1', 'u2', 'u3', 'u4', 'u5', 'u6']) {
      addTask(`task-${userId}`, 4, userId);
      await connectCalendar(userId, tokens(userId));
    }
    expect(await syncAllCalendars(Date.now() - 1)).toBe(0);
    expect(await syncAllCalendars(Date.now() + 40_000)).toBe(6);
    expect(db.calendarLink.rows).toHaveLength(6);
  });
});
