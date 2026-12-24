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

export type CalendarEvent = {id: string; start: Date | null};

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
    throw new Error(`Google token request failed: ${response.status}`);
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

export async function revokeToken(refreshToken: string): Promise<void> {
  await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    body: new URLSearchParams({token: refreshToken}),
    signal: AbortSignal.timeout(8_000),
  });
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

function check(response: Response, ...allowed: number[]) {
  if (!response.ok && !allowed.includes(response.status)) {
    throw new Error(`Google Calendar request failed: ${response.status}`);
  }
}

export async function createCalendar(token: string): Promise<string> {
  const response = await call(token, '', 'POST', {
    summary: 'Priora',
    description: 'Reminders from your Priora board.',
    timeZone: REMINDER_TIMEZONE,
  });
  check(response);
  return ((await response.json()) as {id: string}).id;
}

export async function calendarExists(
  token: string,
  calendarId: string,
): Promise<boolean> {
  const response = await call(
    token,
    `/${encodeURIComponent(calendarId)}/events?maxResults=1`,
  );
  check(response, 403, 404, 410);
  return response.ok;
}

export async function removeCalendar(token: string, calendarId: string) {
  const response = await call(
    token,
    `/${encodeURIComponent(calendarId)}`,
    'DELETE',
  );
  check(response, 404, 410);
}

export async function listEvents(
  token: string,
  calendarId: string,
  from: Date,
): Promise<CalendarEvent[]> {
  const query = new URLSearchParams({
    maxResults: '2500',
    singleEvents: 'true',
    timeMin: from.toISOString(),
  });
  const response = await call(
    token,
    `/${encodeURIComponent(calendarId)}/events?${query}`,
  );
  if (response.status === 404) {
    throw new CalendarAccessError('The Priora calendar was removed');
  }
  check(response);
  const {items = []} = (await response.json()) as {
    items?: {id: string; start?: {dateTime?: string}}[];
  };
  // An event changed to last all day has no time to remind at.
  return items.map((item) => ({
    id: item.id,
    start: item.start?.dateTime ? new Date(item.start.dateTime) : null,
  }));
}

export async function saveEvent(
  token: string,
  calendarId: string,
  task: {taskId: string; title: string; reminderAt: Date},
) {
  const id = eventIdFor(task.taskId);
  const end = new Date(task.reminderAt.getTime() + EVENT_MINUTES * 60_000);
  const event = {
    id,
    status: 'confirmed',
    summary: task.title,
    description: 'From your Priora board.',
    start: {dateTime: task.reminderAt.toISOString(), timeZone: REMINDER_TIMEZONE},
    end: {dateTime: end.toISOString(), timeZone: REMINDER_TIMEZONE},
    // A reminder should not mark the person as busy.
    transparency: 'transparent',
    reminders: {
      useDefault: false,
      overrides: ALERT_MINUTES.map((minutes) => ({method: 'popup', minutes})),
    },
  };
  const events = `/${encodeURIComponent(calendarId)}/events`;
  // Google keeps the id of a removed event, so an update also brings it back.
  const updated = await call(token, `${events}/${id}`, 'PUT', event);
  if (updated.status !== 404) {
    check(updated);
    return;
  }
  const created = await call(token, events, 'POST', event);
  if (created.status === 404) {
    throw new CalendarAccessError('The Priora calendar was removed');
  }
  check(created);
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
  check(response, 404, 410);
}
