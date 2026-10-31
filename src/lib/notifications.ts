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

export async function processDueReminders(now: Date = new Date()) {
  const candidates = await prisma.task.findMany({
    where: {
      reminderAt: {lte: now},
      reminderFiredAt: null,
      status: {in: ['TODO', 'IN_PROGRESS']},
    },
  });

  const due = selectDueReminderTasks(candidates, now);
  const alerts: ReminderAlert[] = [];

  for (const task of due) {
    const payload = notificationForTask(task);
    await prisma.$transaction([
      prisma.notification.create({data: payload}),
      prisma.task.update({
        where: {id: task.id},
        data: {reminderFiredAt: now},
      }),
    ]);
    alerts.push({title: payload.title, body: payload.body});
  }

  return {scanned: candidates.length, created: alerts.length, alerts};
}
