import {ACTIVE_STATUSES} from '@/lib/constants';
import {isDueReminder} from '@/lib/reminder-time';

export type ReminderTask = {
  id: string;
  userId: string;
  title: string;
  status: string;
  reminderAt: Date | null;
  reminderFiredAt: Date | null;
};

export type CreatedNotification = {
  userId: string;
  taskId: string;
  type: 'REMINDER';
  title: string;
  body: string;
};

export function selectDueReminderTasks(
  tasks: ReminderTask[],
  now: Date,
): ReminderTask[] {
  return tasks.filter((task) => {
    if (!task.reminderAt) return false;
    if (!ACTIVE_STATUSES.includes(task.status as (typeof ACTIVE_STATUSES)[number])) {
      return false;
    }
    return isDueReminder(task.reminderAt, now, Boolean(task.reminderFiredAt));
  });
}

export function notificationForTask(task: ReminderTask): CreatedNotification {
  return {
    userId: task.userId,
    taskId: task.id,
    type: 'REMINDER',
    title: 'Reminder',
    body: task.title,
  };
}
