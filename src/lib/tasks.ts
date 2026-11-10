import {
  BOARD_COLUMNS,
  HISTORY_STATUSES,
  TASK_STATUS,
  type TaskStatus,
} from '@/lib/constants';
import {prisma} from '@/lib/db';
import {parsePriority, statusAfterTick} from '@/lib/priority';
import {
  combineIstDateAndTime,
  optionalReminderAt,
} from '@/lib/reminder-time';

export async function listBoardTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      userId,
      status: {in: [...BOARD_COLUMNS]},
    },
    orderBy: [{status: 'asc'}, {rank: 'asc'}],
  });
}

export async function listHistoryTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      userId,
      status: {in: [...HISTORY_STATUSES]},
    },
    orderBy: [{completedAt: 'desc'}, {updatedAt: 'desc'}],
  });
}

export async function createTask(
  userId: string,
  input: {
    title: string;
    notes?: string;
    reminderDate?: string;
    reminderTime?: string;
    priority?: string;
  },
) {
  const title = input.title.trim();
  if (!title) {
    throw new Error('Title is required');
  }

  const reminderAt = optionalReminderAt(
    input.reminderDate,
    input.reminderTime,
  );

  const maxRank = await prisma.task.aggregate({
    where: {userId, status: TASK_STATUS.TODO},
    _max: {rank: true},
  });

  return prisma.task.create({
    data: {
      userId,
      title,
      notes: input.notes?.trim() || null,
      status: TASK_STATUS.TODO,
      priority: parsePriority(input.priority),
      rank: (maxRank._max.rank ?? -1) + 1,
      reminderAt,
    },
  });
}

export async function moveTaskToEnd(
  userId: string,
  taskId: string,
  status: TaskStatus,
) {
  const maxRank = await prisma.task.aggregate({
    where: {userId, status},
    _max: {rank: true},
  });
  return moveTask(userId, taskId, status, (maxRank._max.rank ?? -1) + 1);
}

export async function moveTask(
  userId: string,
  taskId: string,
  status: TaskStatus,
  rank: number,
) {
  const task = await prisma.task.findFirst({where: {id: taskId, userId}});
  if (!task) {
    throw new Error('Task not found');
  }

  const completedAt =
    status === TASK_STATUS.COMPLETED || status === TASK_STATUS.NOT_REQUIRED
      ? new Date()
      : null;

  const clearReminder =
    status === TASK_STATUS.COMPLETED || status === TASK_STATUS.NOT_REQUIRED;

  return prisma.task.update({
    where: {id: taskId},
    data: {
      status,
      rank,
      completedAt,
      ...(clearReminder
        ? {reminderAt: null, reminderFiredAt: null}
        : {}),
    },
  });
}

export async function setTaskPriority(
  userId: string,
  taskId: string,
  priority: string,
) {
  const task = await prisma.task.findFirst({where: {id: taskId, userId}});
  if (!task) {
    throw new Error('Task not found');
  }
  return prisma.task.update({
    where: {id: taskId},
    data: {priority: parsePriority(priority)},
  });
}

export async function toggleTaskDone(userId: string, taskId: string) {
  const task = await prisma.task.findFirst({where: {id: taskId, userId}});
  if (!task) {
    throw new Error('Task not found');
  }
  return moveTask(userId, taskId, statusAfterTick(task.status), 0);
}

export async function reorderColumn(
  userId: string,
  status: TaskStatus,
  orderedIds: string[],
) {
  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.task.updateMany({
        where: {id, userId, status},
        data: {rank: index},
      }),
    ),
  );
}

export async function setTaskReminder(
  userId: string,
  taskId: string,
  dateIso: string,
  timeHm: string,
) {
  const task = await prisma.task.findFirst({where: {id: taskId, userId}});
  if (!task) {
    throw new Error('Task not found');
  }
  if (
    task.status === TASK_STATUS.COMPLETED ||
    task.status === TASK_STATUS.NOT_REQUIRED
  ) {
    throw new Error('Cannot set reminder on archived task');
  }

  const reminderAt = combineIstDateAndTime(dateIso, timeHm);
  return prisma.task.update({
    where: {id: taskId},
    data: {
      reminderAt,
      reminderFiredAt: null,
    },
  });
}

export async function clearTaskReminder(userId: string, taskId: string) {
  const task = await prisma.task.findFirst({where: {id: taskId, userId}});
  if (!task) {
    throw new Error('Task not found');
  }
  return prisma.task.update({
    where: {id: taskId},
    data: {reminderAt: null, reminderFiredAt: null},
  });
}

export async function markNotRequired(userId: string, taskId: string) {
  return moveTask(userId, taskId, TASK_STATUS.NOT_REQUIRED, 0);
}

export async function deleteTask(userId: string, taskId: string) {
  await prisma.task.deleteMany({where: {id: taskId, userId}});
}
