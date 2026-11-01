'use server';

import {revalidatePath} from 'next/cache';
import type {TaskStatus} from '@/lib/constants';
import {requireUserId} from '@/lib/session';
import {
  clearTaskReminder,
  createTask,
  deleteTask,
  markNotRequired,
  moveTask,
  reorderColumn,
  setTaskPriority,
  setTaskReminder,
  toggleTaskDone,
} from '@/lib/tasks';

function revalidateAll() {
  revalidatePath('/');
  revalidatePath('/board');
  revalidatePath('/history');
  revalidatePath('/notifications');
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
  revalidateAll();
}

export async function setPriorityAction(taskId: string, priority: string) {
  const userId = await requireUserId();
  await setTaskPriority(userId, taskId, priority);
  revalidateAll();
}

export async function toggleDoneAction(taskId: string) {
  const userId = await requireUserId();
  await toggleTaskDone(userId, taskId);
  revalidateAll();
}

export async function moveTaskAction(
  taskId: string,
  status: TaskStatus,
  rank: number,
) {
  const userId = await requireUserId();
  await moveTask(userId, taskId, status, rank);
  revalidateAll();
}

export async function reorderColumnAction(
  status: TaskStatus,
  orderedIds: string[],
) {
  const userId = await requireUserId();
  await reorderColumn(userId, status, orderedIds);
  revalidateAll();
}

export async function setReminderAction(formData: FormData) {
  const userId = await requireUserId();
  const taskId = String(formData.get('taskId') ?? '');
  const date = String(formData.get('date') ?? '');
  const time = String(formData.get('time') ?? '09:30');
  await setTaskReminder(userId, taskId, date, time);
  revalidateAll();
}

export async function clearReminderAction(taskId: string) {
  const userId = await requireUserId();
  await clearTaskReminder(userId, taskId);
  revalidateAll();
}

export async function markNotRequiredAction(taskId: string) {
  const userId = await requireUserId();
  await markNotRequired(userId, taskId);
  revalidateAll();
}

export async function deleteTaskAction(taskId: string) {
  const userId = await requireUserId();
  await deleteTask(userId, taskId);
  revalidateAll();
}
