'use client';

import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {Bell, GripVertical} from 'lucide-react';
import type {CSSProperties, ReactNode} from 'react';
import {
  markNotRequiredAction,
  moveTaskAction,
} from '@/app/actions/tasks';
import {ReminderForm} from '@/components/reminder-form';
import {Button} from '@/components/ui/button';
import {TASK_STATUS, type TaskStatus} from '@/lib/constants';
import {formatReminderIst} from '@/lib/reminder-time';
import {cn} from '@/lib/utils';

export type BoardTask = {
  id: string;
  title: string;
  notes: string | null;
  status: string;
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
  const reminderLabel = task.reminderAt
    ? formatReminderIst(new Date(task.reminderAt))
    : null;

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={cn(
        'rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 shadow-sm',
        isDragging && 'opacity-70 ring-2 ring-[var(--accent)]',
      )}
    >
      <div className="flex items-start gap-2">
        {dragHandle}
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggle}
            className="w-full text-left"
          >
            <h3 className="font-medium text-[var(--ink)]">{task.title}</h3>
            {task.notes ? (
              <p className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">
                {task.notes}
              </p>
            ) : null}
            {reminderLabel ? (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--accent)]">
                <Bell className="h-3 w-3" />
                {reminderLabel}
              </p>
            ) : null}
          </button>

          {expanded ? (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                {task.status !== TASK_STATUS.TODO ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      moveTaskAction(task.id, TASK_STATUS.TODO, 0)
                    }
                  >
                    To Todo
                  </Button>
                ) : null}
                {task.status !== TASK_STATUS.IN_PROGRESS ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      moveTaskAction(task.id, TASK_STATUS.IN_PROGRESS, 0)
                    }
                  >
                    In Progress
                  </Button>
                ) : null}
                {task.status !== TASK_STATUS.COMPLETED ? (
                  <Button
                    size="sm"
                    variant="accent"
                    onClick={() =>
                      moveTaskAction(task.id, TASK_STATUS.COMPLETED, 0)
                    }
                  >
                    Complete
                  </Button>
                ) : null}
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

export function statusOf(task: BoardTask): TaskStatus {
  return task.status as TaskStatus;
}
