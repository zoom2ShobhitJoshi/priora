'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {applySpokenChangeAction} from '@/app/actions/tasks';
import {useTimeZone} from '@/components/time-zone';
import {TASK_ACTION_FAILED} from '@/components/use-task-action';
import {Button} from '@/components/ui/button';
import {resolveAmbiguousSchedule} from '@/lib/agent/dictate';
import type {SpokenChangeDraft} from '@/lib/agent/spoken-change';
import {COLUMN_LABELS} from '@/lib/constants';

type ChangeState = 'open' | 'saved' | 'discarded';

export function SpokenChangeCard({
  change,
  state,
  onChange,
  onState,
}: {
  change: SpokenChangeDraft;
  state: ChangeState;
  onChange: (change: SpokenChangeDraft) => void;
  onState: (state: ChangeState) => void;
}) {
  const router = useRouter();
  const zone = useTimeZone();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsAmpm =
    change.warnings.includes('missing_ampm') && !change.reminderTime;
  const canSave =
    !pending &&
    !needsAmpm &&
    (change.kind === 'move' ||
      Boolean(change.reminderDate && change.reminderTime));

  if (state === 'saved') {
    const done =
      change.kind === 'move' && change.status
        ? `Moved to ${COLUMN_LABELS[change.status]}.`
        : 'Reminder updated.';
    return <p className="mt-2 text-xs">{done}</p>;
  }
  if (state === 'discarded') {
    return <p className="mt-2 text-xs">Left the card as it is.</p>;
  }

  function choose(ampm: 'am' | 'pm') {
    if (!change.ambiguousTime) {
      return;
    }
    const resolved = resolveAmbiguousSchedule(
      change.reminderDate,
      change.ambiguousTime,
      ampm,
      {now: new Date(), zone},
    );
    onChange({
      ...change,
      reminderDate: resolved.reminderDate,
      reminderTime: resolved.reminderTime,
      ambiguousTime: null,
      warnings: change.warnings.filter((warning) => warning !== 'missing_ampm'),
    });
  }

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await applySpokenChangeAction({
        taskId: change.taskId,
        kind: change.kind,
        status: change.status,
        reminderDate: change.reminderDate ?? undefined,
        reminderTime: change.reminderTime ?? undefined,
      });
      onState('saved');
      router.refresh();
    } catch {
      setError(TASK_ACTION_FAILED);
    } finally {
      setPending(false);
    }
  }

  const label =
    change.kind === 'move' && change.status
      ? `Move to ${COLUMN_LABELS[change.status]}`
      : 'Update reminder';

  return (
    <div className="mt-3 space-y-2">
      {needsAmpm ? (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => choose('am')}
          >
            AM
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => choose('pm')}
          >
            PM
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="accent"
          disabled={!canSave}
          onClick={() => void confirm()}
        >
          {label}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onState('discarded')}
        >
          Discard
        </Button>
      </div>
    </div>
  );
}
