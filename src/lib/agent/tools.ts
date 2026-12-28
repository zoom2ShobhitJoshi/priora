import {TASK_STATUS} from '@/lib/constants';
import {prisma} from '@/lib/db';
import type {CompletedPeriod} from '@/lib/agent/intents';
import {periodRange} from '@/lib/agent/periods';
import type {Clock} from '@/lib/time-zone';

export async function listTasksForSpeech(userId: string) {
  return prisma.task.findMany({
    where: {userId},
    select: {id: true, title: true, status: true},
    orderBy: [{updatedAt: 'desc'}],
    take: 200,
  });
}

export async function findTasksByTitle(userId: string, query: string) {
  const q = query.trim();
  if (!q) {
    return [];
  }
  return prisma.task.findMany({
    where: {
      userId,
      title: {contains: q, mode: 'insensitive'},
    },
    select: {id: true, title: true, status: true},
    orderBy: [{updatedAt: 'desc'}],
  });
}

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
  clock: Clock,
) {
  const range = periodRange(period, clock);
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
