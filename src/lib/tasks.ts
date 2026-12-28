import {
  ACTIVE_STATUSES,
  BOARD_COLUMNS,
  HISTORY_STATUSES,
  TASK_STATUS,
  type TaskStatus,
} from '@/lib/constants';
import {prisma} from '@/lib/db';
import {parsePriority, statusAfterTick} from '@/lib/priority';
import {combineDateAndTime, optionalReminderAt} from '@/lib/reminder-time';
import {placeInColumn} from '@/lib/task-order';
import {fitTask, NOTES_MAX, TITLE_MAX} from '@/lib/text-limits';
import {timeZoneOf} from '@/lib/user-account';

export async function listBoardTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      userId,
      status: {in: [...BOARD_COLUMNS]},
    },
    orderBy: [{status: 'asc'}, {rank: 'asc'}, {createdAt: 'asc'}, {id: 'asc'}],
  });
}

/** Open tasks with a reminder, soonest first. */
export async function listUpcomingTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      userId,
      status: {in: [...ACTIVE_STATUSES]},
      reminderAt: {not: null},
    },
    orderBy: [{reminderAt: 'asc'}, {createdAt: 'asc'}, {id: 'asc'}],
  });
}

export const HISTORY_PAGE_SIZE = 25;

/** One page of finished tasks, newest first. Past the end gives the last page. */
export async function listHistoryPage(userId: string, wanted: number) {
  const where = {userId, status: {in: [...HISTORY_STATUSES]}};
  const total = await prisma.task.count({where});
  const pages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const page = Math.min(Math.max(1, wanted), pages);
  const tasks = await prisma.task.findMany({
    where,
    // The id settles ties, so no task is on two pages or on none.
    orderBy: [{completedAt: 'desc'}, {updatedAt: 'desc'}, {id: 'desc'}],
    skip: (page - 1) * HISTORY_PAGE_SIZE,
    take: HISTORY_PAGE_SIZE,
  });
  return {tasks, page, pages, total};
}

/** The page number in an address. Anything else means the first page. */
export function parsePage(raw: string | string[] | undefined): number {
  return typeof raw === 'string' && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) : 1;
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
  const {title, notes} = fitTask(input.title, input.notes);
  if (!title) {
    throw new Error('Title is required');
  }
  if (notes.length > NOTES_MAX) {
    throw new Error('Notes are too long');
  }

  const reminderAt = optionalReminderAt(
    input.reminderDate,
    input.reminderTime,
    await timeZoneOf(userId),
  );

  const maxRank = await prisma.task.aggregate({
    where: {userId, status: TASK_STATUS.TODO},
    _max: {rank: true},
  });

  return prisma.task.create({
    data: {
      userId,
      title,
      notes: notes || null,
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
  return moveTask(userId, taskId, status, Number.MAX_SAFE_INTEGER);
}

/** Puts a card at an index in a column and renumbers that column to match. */
export async function moveTask(
  userId: string,
  taskId: string,
  status: TaskStatus,
  index: number,
) {
  return prisma.$transaction(async (tx) => {
    // One move at a time per user, so two moves can't number from the same list.
    await tx.$queryRaw`
      SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE
    `;

    const task = await tx.task.findFirst({where: {id: taskId, userId}});
    if (!task) {
      throw new Error('Task not found');
    }

    const column = await tx.task.findMany({
      where: {userId, status},
      select: {id: true},
      orderBy: [{rank: 'asc'}, {createdAt: 'asc'}, {id: 'asc'}],
    });
    const orderedIds = placeInColumn(
      column.map((row) => row.id),
      taskId,
      index,
    );

    const archived =
      status === TASK_STATUS.COMPLETED || status === TASK_STATUS.NOT_REQUIRED;
    // Reordering inside a column keeps the original completion time.
    const completedAt = !archived
      ? null
      : task.status === status && task.completedAt
        ? task.completedAt
        : new Date();

    const moved = await tx.task.update({
      where: {id: taskId},
      data: {
        status,
        rank: orderedIds.indexOf(taskId),
        completedAt,
        ...(archived ? {reminderAt: null, reminderFiredAt: null} : {}),
      },
    });

    // Raw SQL leaves updatedAt alone: the board's period filter reads it, and
    // the other cards only shifted.
    await tx.$executeRaw`
      UPDATE "Task" AS t
      SET "rank" = o.ord::int - 1
      FROM unnest(${orderedIds}::text[]) WITH ORDINALITY AS o(id, ord)
      WHERE t."id" = o.id
        AND t."userId" = ${userId}
        AND t."status" = ${status}
        AND t."rank" <> o.ord::int - 1
    `;

    return moved;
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

export async function renameTask(
  userId: string,
  taskId: string,
  rawTitle: string,
) {
  const title = rawTitle.trim();
  if (!title) {
    throw new Error('Title is required');
  }
  if (title.length > TITLE_MAX) {
    throw new Error('Title is too long');
  }
  const task = await prisma.task.findFirst({where: {id: taskId, userId}});
  if (!task) {
    throw new Error('Task not found');
  }
  return prisma.task.update({where: {id: taskId}, data: {title}});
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

  const reminderAt = combineDateAndTime(
    dateIso,
    timeHm,
    await timeZoneOf(userId),
  );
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
