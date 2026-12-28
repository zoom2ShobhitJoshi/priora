'use server';

import {revalidatePath} from 'next/cache';
import {after} from 'next/server';
import {syncCalendar} from '@/lib/calendar/sync';
import {TASK_STATUS, type TaskStatus} from '@/lib/constants';
import {requireUserId} from '@/lib/session';
import {
  clearTaskReminder,
  createTask,
  deleteTask,
  markNotRequired,
  moveTask,
  moveTaskToEnd,
  renameTask,
  reorderColumn,
  setTaskPriority,
  setTaskReminder,
  toggleTaskDone,
} from '@/lib/tasks';

function revalidateAll(userId: string) {
  revalidatePath('/');
  revalidatePath('/board');
  revalidatePath('/upcoming');
  revalidatePath('/history');
  revalidatePath('/notifications');
  after(() => syncCalendar(userId, {retry: true}));
}

export async function createTaskAction(formData: FormData) {
  const userId = await requireUserId();
  const title = String(formData.get('title') ?? '');
  const notes = String(formData.get('notes') ?? '');
  const reminderDate = String(formData.get('reminderDate') ?? '');
  const reminderTime = String(formData.get('reminderTime') ?? '');
  const priority = String(formData.get('priority') ?? '');
  await createTask(userId, {
    title,
    notes: notes || undefined,
    reminderDate: reminderDate || undefined,
    reminderTime: reminderTime || undefined,
    priority,
  });
  revalidateAll(userId);
}

export async function createDictatedTaskAction(input: {
  title: string;
  notes?: string;
  priority?: string;
  reminderDate?: string;
  reminderTime?: string;
}) {
  const userId = await requireUserId();
  const task = await createTask(userId, {
    title: input.title,
    notes: input.notes?.trim() || undefined,
    priority: input.priority,
    reminderDate: input.reminderDate?.trim() || undefined,
    reminderTime: input.reminderTime?.trim() || undefined,
  });
  revalidateAll(userId);
  return {id: task.id};
}

export async function applySpokenChangeAction(input: {
  taskId: string;
  kind: 'move' | 'reschedule';
  status?: TaskStatus;
  reminderDate?: string;
  reminderTime?: string;
}) {
  const userId = await requireUserId();
  if (input.kind === 'move') {
    if (!isBoardStatus(input.status)) {
      throw new Error('Status is required');
    }
    await moveTaskToEnd(userId, input.taskId, input.status);
  } else {
    const date = input.reminderDate?.trim() ?? '';
    const time = input.reminderTime?.trim() ?? '';
    if (!date || !time) {
      throw new Error('Reminder is required');
    }
    await setTaskReminder(userId, input.taskId, date, time);
  }
  revalidateAll(userId);
}

function isBoardStatus(status: TaskStatus | undefined): status is TaskStatus {
  return (
    status === TASK_STATUS.TODO ||
    status === TASK_STATUS.IN_PROGRESS ||
    status === TASK_STATUS.COMPLETED ||
    status === TASK_STATUS.NOT_REQUIRED
  );
}

export async function renameTaskAction(taskId: string, title: string) {
  const userId = await requireUserId();
  await renameTask(userId, taskId, title);
  revalidateAll(userId);
}

export async function setPriorityAction(taskId: string, priority: string) {
  const userId = await requireUserId();
  await setTaskPriority(userId, taskId, priority);
  revalidateAll(userId);
}

export async function toggleDoneAction(taskId: string) {
  const userId = await requireUserId();
  await toggleTaskDone(userId, taskId);
  revalidateAll(userId);
}

export async function moveTaskAction(
  taskId: string,
  status: TaskStatus,
  rank: number,
) {
  const userId = await requireUserId();
  if (!isBoardStatus(status)) {
    throw new Error('Status is required');
  }
  await moveTask(userId, taskId, status, rank);
  revalidateAll(userId);
}

export async function reorderColumnAction(
  status: TaskStatus,
  orderedIds: string[],
) {
  const userId = await requireUserId();
  await reorderColumn(userId, status, orderedIds);
  revalidateAll(userId);
}

export async function setReminderAction(formData: FormData) {
  const userId = await requireUserId();
  const taskId = String(formData.get('taskId') ?? '');
  const date = String(formData.get('date') ?? '');
  const time = String(formData.get('time') ?? '09:30');
  await setTaskReminder(userId, taskId, date, time);
  revalidateAll(userId);
}

export async function clearReminderAction(taskId: string) {
  const userId = await requireUserId();
  await clearTaskReminder(userId, taskId);
  revalidateAll(userId);
}

export async function markNotRequiredAction(taskId: string) {
  const userId = await requireUserId();
  await markNotRequired(userId, taskId);
  revalidateAll(userId);
}

export async function deleteTaskAction(taskId: string) {
  const userId = await requireUserId();
  await deleteTask(userId, taskId);
  revalidateAll(userId);
}
