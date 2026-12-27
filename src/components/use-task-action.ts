'use client';

import {useState} from 'react';
import {useAutoClear} from '@/components/use-auto-clear';

/**
 * Runs a change to a task and says so when it did not reach the server, which
 * is common on a phone. Without this the tap would seem to do nothing.
 */
export function useTaskAction() {
  const [failed, setFailed] = useState(false);
  useAutoClear(failed || null, 5_000, () => setFailed(false));

  async function run(action: () => Promise<unknown>) {
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    }
  }

  return {failed, run};
}

export const TASK_ACTION_FAILED =
  'That was not saved. Check your connection and try again.';
