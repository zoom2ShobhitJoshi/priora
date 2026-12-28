import type {ReminderAlert} from '@/lib/notification-alert';
import {prisma} from '@/lib/db';
import {
  notificationForTask,
  selectDueReminderTasks,
} from '@/lib/fire-reminders';

export async function listNotifications(userId: string) {
  return prisma.notification.findMany({
    where: {userId},
    orderBy: {createdAt: 'desc'},
    include: {task: true},
  });
}

export async function unreadNotificationCount(userId: string) {
  return prisma.notification.count({
    where: {userId, readAt: null},
  });
}

export async function markNotificationRead(userId: string, id: string) {
  return prisma.notification.updateMany({
    where: {id, userId},
    data: {readAt: new Date()},
  });
}

export async function markAllNotificationsRead(userId: string) {
  return prisma.notification.updateMany({
    where: {userId, readAt: null},
    data: {readAt: new Date()},
  });
}

/** When this person's next reminder is due, or null when none is set. */
export async function nextReminderAt(
  userId: string,
  now = new Date(),
): Promise<Date | null> {
  const task = await prisma.task.findFirst({
    where: {
      userId,
      reminderAt: {gt: now},
      reminderFiredAt: null,
      status: {in: ['TODO', 'IN_PROGRESS']},
    },
    orderBy: {reminderAt: 'asc'},
    select: {reminderAt: true},
  });
  return task?.reminderAt ?? null;
}

/**
 * Fires due reminders into the inbox. Pass userId to limit the sweep to one
 * user. The returned alerts carry task titles, so only the cron (which never
 * returns them) should run it for everyone.
 */
export async function processDueReminders(
  now: Date = new Date(),
  options: {
    userId?: string;
    /** Runs when something is due, and may still move its reminder. */
    beforeFiring?: (taskIds: string[]) => Promise<unknown>;
  } = {},
) {
  const query = {
    where: {
      ...(options.userId ? {userId: options.userId} : {}),
      reminderAt: {lte: now},
      reminderFiredAt: null,
      status: {in: ['TODO', 'IN_PROGRESS']},
    },
  };
  let candidates = await prisma.task.findMany(query);
  if (options.beforeFiring && candidates.length > 0) {
    await options.beforeFiring(candidates.map((task) => task.id));
    candidates = await prisma.task.findMany(query);
  }

  const due = selectDueReminderTasks(candidates, now);
  const alerts: ReminderAlert[] = [];

  for (const task of due) {
    const payload = notificationForTask(task);
    // Claim first so two sweeps racing on the same task fire it only once.
    const fired = await prisma.$transaction(async (tx) => {
      const claimed = await tx.task.updateMany({
        where: {
          id: task.id,
          reminderAt: task.reminderAt,
          reminderFiredAt: null,
        },
        data: {reminderFiredAt: now},
      });
      if (claimed.count === 0) {
        return false;
      }
      await tx.notification.create({data: payload});
      return true;
    });
    if (fired) {
      alerts.push({title: payload.title, body: payload.body});
    }
  }

  return {scanned: candidates.length, created: alerts.length, alerts};
}
