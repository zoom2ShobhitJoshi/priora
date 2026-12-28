'use client';

import {clearReminderAction, setReminderAction} from '@/app/actions/tasks';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useTimeZone} from '@/components/time-zone';
import {toDateInputValue, toTimeInputValue} from '@/lib/reminder-time';
import {zoneLabel} from '@/lib/time-zone';

type ReminderFormProps = {
  taskId: string;
  reminderAt: Date | string | null;
  /** Says so when a change did not go through. */
  run: (action: () => Promise<unknown>) => Promise<void>;
};

export function ReminderForm({taskId, reminderAt, run}: ReminderFormProps) {
  const zone = useTimeZone();
  const existing = reminderAt ? new Date(reminderAt) : null;
  const defaultDate = toDateInputValue(existing ?? new Date(), zone);
  const defaultTime = existing ? toTimeInputValue(existing, zone) : '09:30';

  return (
    <div className="space-y-2 border-t border-[var(--line)] pt-3">
      <p className="text-xs font-semibold text-[var(--ink)]">
        Reminder ({zoneLabel(existing ?? new Date(), zone)})
      </p>
      <form
        // The fields start again when the time zone changes.
        key={zone}
        action={(data) => run(() => setReminderAction(data))}
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="taskId" value={taskId} />
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Date
          <Input type="date" name="date" required defaultValue={defaultDate} />
        </label>
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Time
          <Input type="time" name="time" required defaultValue={defaultTime} />
        </label>
        <Button type="submit" size="sm" variant="accent">
          Save
        </Button>
      </form>
      {existing ? (
        <form action={() => run(() => clearReminderAction(taskId))}>
          <Button type="submit" size="sm" variant="outline">
            Clear reminder
          </Button>
        </form>
      ) : null}
      <p className="text-xs text-[var(--muted)]">
        Default time is 9:30 AM. Fired reminders appear under Notifications.
      </p>
    </div>
  );
}
