import {describe, expect, it, vi} from 'vitest';
import {
  GEMINI_TASK_MODEL,
  cleanWithGemini,
} from '@/lib/agent/gemini-task';

/** Tuesday 10 November 2026, 10:00 IST. */
const NOW = {
  now: new Date('2026-11-10T04:30:00.000Z'),
  zone: 'Asia/Kolkata',
};

const TASK_JSON = JSON.stringify({
  title: 'a new version of Para',
  notes: '',
  priority: 'MEDIUM',
  reminderDate: '2026-11-11',
  reminderTime: '11:00',
  needsAmpm: false,
  hour: null,
  minute: null,
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {status});
}

describe('cleanWithGemini', () => {
  it('calls Gemini 3.1 Flash-Lite with thinking off and a short reply cap', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        candidates: [{content: {parts: [{text: TASK_JSON}]}}],
      }),
    );
    const draft = await cleanWithGemini('ship it tomorrow', NOW, {
      apiKey: 'test-key',
      fetchImpl,
    });
    expect(draft).toMatchObject({
      action: 'create',
      draft: {
        title: 'A new version of Priora',
        reminderDate: '2026-11-11',
        reminderTime: '11:00',
      },
    });
    const call = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const [url, init] = call;
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TASK_MODEL}:generateContent`,
    );
    expect(url).not.toContain('test-key');
    expect(GEMINI_TASK_MODEL).toBe('gemini-3.1-flash-lite');
    const headers = new Headers(init.headers);
    expect(headers.get('x-goog-api-key')).toBe('test-key');
    const body = JSON.parse(String(init.body)) as {
      generationConfig: {
        maxOutputTokens: number;
        thinkingConfig: {thinkingBudget: number};
      };
      tools?: unknown;
    };
    expect(body.generationConfig.maxOutputTokens).toBeLessThanOrEqual(256);
    expect(body.generationConfig.thinkingConfig.thinkingBudget).toBe(0);
    expect(body.tools).toBeUndefined();
  });

  it('sends the card list and keeps the chosen card id', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    action: 'move',
                    taskId: 'card-mark',
                    status: 'NOT_REQUIRED',
                    query: null,
                  }),
                },
              ],
            },
          },
        ],
      }),
    );
    await expect(
      cleanWithGemini('I do not need the mark one anymore', NOW, {
        apiKey: 'test-key',
        fetchImpl,
        cards: [
          {
            id: 'card-mark',
            title: 'Mark the ship latest version of Priora',
            status: 'TODO',
          },
        ],
      }),
    ).resolves.toEqual({
      action: 'move',
      taskId: 'card-mark',
      query: '',
      status: 'NOT_REQUIRED',
    });
    const call = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(call[1].body)) as {
      contents: Array<{parts: Array<{text: string}>}>;
    };
    const prompt = body.contents[0].parts[0].text;
    expect(prompt).toContain('card-mark');
    expect(prompt).toContain('Mark the ship latest version of Priora');
    expect(prompt).not.toContain(
      'Turn this spoken sentence into one Priora task',
    );
  });

  it('reads a move to Not Required instead of a new task', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    action: 'move',
                    query: 'newest version of Para',
                    status: 'NOT_REQUIRED',
                  }),
                },
              ],
            },
          },
        ],
      }),
    );
    await expect(
      cleanWithGemini('please mark the para one as not required', NOW, {
        apiKey: 'test-key',
        fetchImpl,
      }),
    ).resolves.toEqual({
      action: 'move',
      query: 'newest version of Priora',
      status: 'NOT_REQUIRED',
    });
  });

  it('returns null when the key is missing or the call fails', async () => {
    await expect(
      cleanWithGemini('ship it', NOW, {apiKey: undefined, fetchImpl: vi.fn()}),
    ).resolves.toBeNull();
    const fetchImpl = vi.fn(async () => jsonResponse({error: 'nope'}, 402));
    await expect(
      cleanWithGemini('ship it', NOW, {apiKey: 'test-key', fetchImpl}),
    ).resolves.toBeNull();
  });
});
