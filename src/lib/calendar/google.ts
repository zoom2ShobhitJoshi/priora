import {eventIdFor} from '@/lib/calendar/plan';
import {REMINDER_TIMEZONE} from '@/lib/constants';

export const CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.app.created';

const API = 'https://www.googleapis.com/calendar/v3/calendars';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const EVENT_MINUTES = 15;
const ALERT_MINUTES = [10, 0];

/** Access was taken away or the calendar is gone. Only the person can fix it. */
export class CalendarAccessError extends Error {}

/** Google refused one request. A temporary refusal is worth sending again. */
export class GoogleRequestError extends Error {
  constructor(
    message: string,
    readonly temporary: boolean,
  ) {
    super(message);
  }
}

/** No answer at all, such as a timeout, also counts as temporary. */
export function isTemporary(error: unknown): boolean {
  return error instanceof GoogleRequestError
    ? error.temporary
    : !(error instanceof CalendarAccessError);
}

export type CalendarEvent = {
  id: string;
  start: Date | null;
  end: Date | null;
};

type TokenReply = {
  access_token?: string;
  refresh_token?: string;
  scope?: string;
  error?: string;
};

export function calendarConfigured(): boolean {
  return Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
}

export function calendarRedirectUri(origin: string): string {
  return `${origin}/api/calendar/callback`;
}

export function consentUrl(input: {
  origin: string;
  state: string;
  challenge: string;
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.AUTH_GOOGLE_ID ?? '',
    redirect_uri: calendarRedirectUri(input.origin),
    response_type: 'code',
    scope: CALENDAR_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state: input.state,
    code_challenge: input.challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

async function requestToken(
  fields: Record<string, string>,
): Promise<TokenReply> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.AUTH_GOOGLE_ID ?? '',
      client_secret: process.env.AUTH_GOOGLE_SECRET ?? '',
      ...fields,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  const reply = (await response.json().catch(() => ({}))) as TokenReply;
  if (reply.error === 'invalid_grant') {
    throw new CalendarAccessError('Google no longer accepts the connection');
  }
  if (!response.ok || !reply.access_token) {
    throw new GoogleRequestError(
      `Google token request failed: ${response.status} ${reply.error ?? ''}`,
      isTemporaryStatus(response.status, reply.error),
    );
  }
  return reply;
}

export function exchangeCode(input: {
  code: string;
  verifier: string;
  origin: string;
}): Promise<TokenReply> {
  return requestToken({
    grant_type: 'authorization_code',
    code: input.code,
    code_verifier: input.verifier,
    redirect_uri: calendarRedirectUri(input.origin),
  });
}

export async function accessTokenFrom(refreshToken: string): Promise<string> {
  const reply = await requestToken({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  return reply.access_token!;
}

async function call(
  token: string,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<Response> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? {'content-type': 'application/json'} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 401) {
    throw new CalendarAccessError('Google refused the access token');
  }
  return response;
}

function isTemporaryStatus(status: number, reason = ''): boolean {
  // Google also answers 403 when too many requests arrive.
  return (
    status === 429 || status >= 500 || /rate_?limit|quota_?exceeded/i.test(reason)
  );
}

async function check(response: Response, ...allowed: number[]) {
  if (response.ok || allowed.includes(response.status)) {
    return;
  }
  // Google names the cause, such as accessNotConfigured when the API is off.
  const body = (await response.json().catch(() => null)) as {
    error?: {errors?: {reason?: string}[]};
  } | null;
  const reason = body?.error?.errors?.[0]?.reason ?? 'no reason given';
  throw new GoogleRequestError(
    `Google Calendar request failed: ${response.status} ${reason}`,
    isTemporaryStatus(response.status, reason),
  );
}

export async function createCalendar(token: string): Promise<string> {
  const response = await call(token, '', 'POST', {
    summary: 'Priora',
    description: 'Reminders from your Priora board.',
    timeZone: REMINDER_TIMEZONE,
  });
  await check(response);
  return ((await response.json()) as {id: string}).id;
}

/** False when it was deleted, or belongs to another Google account. */
export async function calendarExists(
  token: string,
  calendarId: string,
): Promise<boolean> {
  const response = await call(
    token,
    `/${encodeURIComponent(calendarId)}/events?maxResults=1`,
  );
  try {
    await check(response, 404, 410);
  } catch (error) {
    if (response.status === 403 && !isTemporary(error)) {
      return false;
    }
    throw error;
  }
  return response.ok;
}

export async function removeCalendar(token: string, calendarId: string) {
  const response = await call(
    token,
    `/${encodeURIComponent(calendarId)}`,
    'DELETE',
  );
  await check(response, 404, 410);
}

export async function listEvents(
  token: string,
  calendarId: string,
): Promise<CalendarEvent[]> {
  type Time = {dateTime?: string};
  type Page = {
    items?: {id: string; start?: Time; end?: Time}[];
    nextPageToken?: string;
  };
  const items: NonNullable<Page['items']> = [];
  let pageToken: string | undefined;
  // Google may end a page early, so only a missing token means the end.
  do {
    const query = new URLSearchParams({
      maxResults: '2500',
      ...(pageToken ? {pageToken} : {}),
    });
    const response = await call(
      token,
      `/${encodeURIComponent(calendarId)}/events?${query}`,
    );
    if (response.status === 404) {
      throw new CalendarAccessError('The Priora calendar was removed');
    }
    await check(response);
    const page = (await response.json()) as Page;
    items.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  // An event changed to last all day has no time to remind at.
  const time = (value?: Time) =>
    value?.dateTime ? new Date(value.dateTime) : null;
  return items.map((item) => ({
    id: item.id,
    start: time(item.start),
    end: time(item.end),
  }));
}

/**
 * Adds the event, or updates `existing`. An update leaves alone what the person
 * set in Google Calendar: notes, place, colour, alerts and how long it lasts.
 */
export async function saveEvent(
  token: string,
  calendarId: string,
  task: {taskId: string; title: string; reminderAt: Date},
  existing?: CalendarEvent,
) {
  const id = eventIdFor(task.taskId);
  const lasts =
    existing?.start && existing.end
      ? existing.end.getTime() - existing.start.getTime()
      : EVENT_MINUTES * 60_000;
  // An all-day event has a date, which has to go when it gets a time.
  const at = (time: number) => ({
    dateTime: new Date(time).toISOString(),
    timeZone: REMINDER_TIMEZONE,
    ...(existing ? {date: null} : {}),
  });
  const start = task.reminderAt.getTime();
  const shown = {
    summary: task.title,
    start: at(start),
    end: at(start + lasts),
  };
  const events = `/${encodeURIComponent(calendarId)}/events`;
  if (existing) {
    const changed = await call(token, `${events}/${id}`, 'PATCH', shown);
    if (changed.status !== 404 && changed.status !== 410) {
      await check(changed);
      return;
    }
    // It was deleted a moment ago, so it is added again below.
    return saveEvent(token, calendarId, task);
  }
  const event = {
    ...shown,
    id,
    status: 'confirmed',
    description: 'From your Priora board.',
    // A reminder should not mark the person as busy.
    transparency: 'transparent',
    reminders: {
      useDefault: false,
      overrides: ALERT_MINUTES.map((minutes) => ({method: 'popup', minutes})),
    },
  };
  // Google keeps the id of a removed event, so an update also brings it back.
  const updated = await call(token, `${events}/${id}`, 'PUT', event);
  if (updated.status !== 404) {
    await check(updated);
    return;
  }
  const created = await call(token, events, 'POST', event);
  if (created.status === 404) {
    throw new CalendarAccessError('The Priora calendar was removed');
  }
  await check(created);
}

export async function removeEvent(
  token: string,
  calendarId: string,
  taskId: string,
) {
  const response = await call(
    token,
    `/${encodeURIComponent(calendarId)}/events/${eventIdFor(taskId)}`,
    'DELETE',
  );
  await check(response, 404, 410);
}
