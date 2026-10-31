import {TASK_STATUS} from '@/lib/constants';
import {prisma} from '@/lib/db';
import type {CompletedPeriod} from '@/lib/agent/intents';
import {istPeriodRange} from '@/lib/agent/periods';

export async function searchUserTasks(userId: string, query: string) {
  const q = query.trim().toLowerCase();
  const tasks = await prisma.task.findMany({
    where: {userId},
    orderBy: [{updatedAt: 'desc'}],
    take: 200,
  });
  return tasks
    .filter((task) => {
      const title = task.title.toLowerCase();
      const notes = (task.notes ?? '').toLowerCase();
      return title.includes(q) || notes.includes(q);
    })
    .slice(0, 20);
}

export async function listCompletedInPeriod(
  userId: string,
  period: CompletedPeriod,
  now: Date = new Date(),
) {
  const range = istPeriodRange(period, now);
  const tasks = await prisma.task.findMany({
    where: {
      userId,
      status: TASK_STATUS.COMPLETED,
      completedAt: {
        gte: range.start,
        lte: range.end,
      },
    },
    orderBy: [{completedAt: 'desc'}],
  });
  return {tasks, range};
}

export async function boardStatusCounts(userId: string) {
  const [todo, inProgress, completed] = await Promise.all([
    prisma.task.count({
      where: {userId, status: TASK_STATUS.TODO},
    }),
    prisma.task.count({
      where: {userId, status: TASK_STATUS.IN_PROGRESS},
    }),
    prisma.task.count({
      where: {userId, status: TASK_STATUS.COMPLETED},
    }),
  ]);
  return {todo, inProgress, completed};
}
