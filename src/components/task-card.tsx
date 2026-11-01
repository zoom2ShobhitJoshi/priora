'use client';

import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {Bell, Check, GripVertical} from 'lucide-react';
import type {CSSProperties, ReactNode} from 'react';
import {
  markNotRequiredAction,
  moveTaskAction,
  setPriorityAction,
  toggleDoneAction,
} from '@/app/actions/tasks';
import {PriorityPicker} from '@/components/priority-picker';
import {ReminderForm} from '@/components/reminder-form';
import {Button} from '@/components/ui/button';
import {TASK_STATUS, type TaskStatus} from '@/lib/constants';
import {
  PRIORITY_COLOR,
  parsePriority,
  type TaskPriority,
} from '@/lib/priority';
import {formatReminderIst, isOverdueOpenReminder} from '@/lib/reminder-time';
import {cn} from '@/lib/utils';

export type BoardTask = {
  id: string;
  title: string;
  notes: string | null;
  status: string;
  priority: string;
  rank: number;
  reminderAt: Date | string | null;
  reminderFiredAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  completedAt: Date | string | null;
};

type TaskCardProps = {
  task: BoardTask;
  expanded: boolean;
  onToggle: () => void;
  /** When false, skip dnd-kit hooks (SSR / pre-mount). */
  dragEnabled?: boolean;
};

export function TaskCard({
  task,
  expanded,
  onToggle,
  dragEnabled = true,
}: TaskCardProps) {
  if (!dragEnabled) {
    return (
      <TaskCardFrame
        task={task}
        expanded={expanded}
        onToggle={onToggle}
        dragHandle={
          <span className="mt-0.5 text-[var(--muted)]" aria-hidden>
            <GripVertical className="h-4 w-4" />
          </span>
        }
      />
    );
  }

  return (
    <SortableTaskCard task={task} expanded={expanded} onToggle={onToggle} />
  );
}

function SortableTaskCard({task, expanded, onToggle}: TaskCardProps) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} =
    useSortable({id: task.id, data: {status: task.status}});

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <TaskCardFrame
      task={task}
      expanded={expanded}
      onToggle={onToggle}
      setNodeRef={setNodeRef}
      style={style}
      isDragging={isDragging}
      dragHandle={
        <button
          type="button"
          className="mt-0.5 cursor-grab text-[var(--muted)] active:cursor-grabbing"
          aria-label="Drag task"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      }
    />
  );
}

function TaskCardFrame({
  task,
  expanded,
  onToggle,
  dragHandle,
  setNodeRef,
  style,
  isDragging = false,
}: {
  task: BoardTask;
  expanded: boolean;
  onToggle: () => void;
  dragHandle: ReactNode;
  setNodeRef?: (node: HTMLElement | null) => void;
  style?: CSSProperties;
  isDragging?: boolean;
}) {
  const reminderAt = task.reminderAt ? new Date(task.reminderAt) : null;
  const overdue = isOverdueOpenReminder(reminderAt, task.status, new Date());
  const reminderLabel = reminderAt
    ? `${overdue ? 'Overdue · ' : ''}${formatReminderIst(reminderAt)}`
    : null;
  const priority = parsePriority(task.priority);
  const done = task.status === TASK_STATUS.COMPLETED;

  return (
    <article
      ref={setNodeRef}
      style={{...style, borderLeftColor: PRIORITY_COLOR[priority]}}
      className={cn(
        'rounded-xl border border-[var(--line)] border-l-4 bg-[var(--surface)] p-3 shadow-sm',
        isDragging && 'opacity-70 ring-2 ring-[var(--accent)]',
      )}
    >
      <div className="flex items-start gap-2">
        {dragHandle}
        <button
          type="button"
          aria-label={done ? 'Mark as todo' : 'Mark complete'}
          aria-pressed={done}
          onClick={() => toggleDoneAction(task.id)}
          className={cn(
            'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border',
            done
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-[var(--line)] text-transparent hover:border-[var(--ink)]',
          )}
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggle}
            className="w-full text-left"
          >
            <h3 className="flex items-center gap-2 font-medium text-[var(--ink)]">
              <span
                aria-hidden
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{background: PRIORITY_COLOR[priority]}}
              />
              {task.title}
            </h3>
            {task.notes ? (
              <p className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">
                {task.notes}
              </p>
            ) : null}
            {reminderLabel ? (
              <p
                className={cn(
                  'mt-2 inline-flex items-center gap-1 text-xs',
                  overdue
                    ? 'font-medium text-[var(--accent)]'
                    : 'text-[var(--muted)]',
                )}
              >
                <Bell className="h-3 w-3" />
                {reminderLabel}
              </p>
            ) : null}
          </button>

          {expanded ? (
            <div className="mt-3 space-y-3">
              <PriorityPicker
                value={priority}
                onSelect={(next: TaskPriority) =>
                  setPriorityAction(task.id, next)
                }
              />
              <div className="flex flex-wrap gap-2">
                <StatusMoveButton
                  taskId={task.id}
                  current={task.status}
                  status={TASK_STATUS.TODO}
                  label="Todo"
                />
                <StatusMoveButton
                  taskId={task.id}
                  current={task.status}
                  status={TASK_STATUS.IN_PROGRESS}
                  label="In Progress"
                />
                <StatusMoveButton
                  taskId={task.id}
                  current={task.status}
                  status={TASK_STATUS.COMPLETED}
                  label="Complete"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => markNotRequiredAction(task.id)}
                >
                  Not required
                </Button>
              </div>
              {task.status === TASK_STATUS.TODO ||
              task.status === TASK_STATUS.IN_PROGRESS ? (
                <ReminderForm
                  taskId={task.id}
                  reminderAt={task.reminderAt}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function StatusMoveButton({
  taskId,
  current,
  status,
  label,
}: {
  taskId: string;
  current: string;
  status: TaskStatus;
  label: string;
}) {
  if (current === status) {
    return (
      <span className="inline-flex h-8 items-center rounded-md bg-[var(--ink)] px-3 text-xs font-medium text-[var(--surface)]">
        {label}
      </span>
    );
  }

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => moveTaskAction(taskId, status, 0)}
    >
      {label}
    </Button>
  );
}

export function statusOf(task: BoardTask): TaskStatus {
  return task.status as TaskStatus;
}
