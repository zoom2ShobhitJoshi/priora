'use client';

import {
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {createTaskAction, moveTaskAction} from '@/app/actions/tasks';
import {PriorityPicker} from '@/components/priority-picker';
import {TaskCard, type BoardTask} from '@/components/task-card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {
  BOARD_LIMIT_OPTIONS,
  BOARD_PERIOD_OPTIONS,
  BOARD_PRIORITY_OPTIONS,
  DEFAULT_BOARD_FILTER,
  filterTasksForBoardDetailed,
  parseBoardFilter,
  type BoardFilter,
  type BoardLimit,
  type BoardPeriod,
  type BoardPriority,
} from '@/lib/board-filter';
import {
  BOARD_COLUMNS,
  COLUMN_LABELS,
  type TaskStatus,
} from '@/lib/constants';

const FILTER_STORAGE_KEY = 'priora.boardFilter';

type KanbanBoardProps = {
  tasks: BoardTask[];
};

export function KanbanBoard({tasks}: KanbanBoardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<BoardFilter>(DEFAULT_BOARD_FILTER);
  const [filterReady, setFilterReady] = useState(false);
  const [dndReady, setDndReady] = useState(false);
  const [, startTransition] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FILTER_STORAGE_KEY);
      if (raw) {
        setFilter(parseBoardFilter(JSON.parse(raw)));
      }
    } catch {
      // Ignore invalid stored filters.
    }
    setFilterReady(true);
    setDndReady(true);
  }, []);

  useEffect(() => {
    if (!filterReady) {
      return;
    }
    window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filter));
  }, [filter, filterReady]);

  const byStatus = useMemo(() => {
    const map: Record<TaskStatus, BoardTask[]> = {
      TODO: [],
      IN_PROGRESS: [],
      COMPLETED: [],
      NOT_REQUIRED: [],
    };
    for (const task of tasks) {
      const status = task.status as TaskStatus;
      if (map[status]) {
        map[status].push(task);
      }
    }
    for (const key of BOARD_COLUMNS) {
      map[key].sort((a, b) => a.rank - b.rank);
    }
    return map;
  }, [tasks]);

  const {visibleByStatus, hiddenByStatus} = useMemo(() => {
    const {visible, hiddenByStatus: hidden} = filterTasksForBoardDetailed(
      tasks,
      filter,
    );
    const map: Record<TaskStatus, BoardTask[]> = {
      TODO: [],
      IN_PROGRESS: [],
      COMPLETED: [],
      NOT_REQUIRED: [],
    };
    for (const task of visible) {
      const status = task.status as TaskStatus;
      if (map[status]) {
        map[status].push(task);
      }
    }
    for (const key of BOARD_COLUMNS) {
      map[key].sort((a, b) => a.rank - b.rank);
    }
    return {visibleByStatus: map, hiddenByStatus: hidden};
  }, [tasks, filter]);

  const activeTask = tasks.find((t) => t.id === activeId) ?? null;
  const totalHidden = BOARD_COLUMNS.reduce(
    (sum, status) => sum + hiddenByStatus[status],
    0,
  );

  function onDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const {active, over} = event;
    if (!over) return;

    const taskId = String(active.id);
    const activeTaskLocal = tasks.find((t) => t.id === taskId);
    if (!activeTaskLocal) return;

    const overId = String(over.id);
    let nextStatus = activeTaskLocal.status as TaskStatus;
    let nextRank = 0;

    // Rank against the full column so hidden/filtered cards keep stable order.
    if (BOARD_COLUMNS.includes(overId as TaskStatus)) {
      nextStatus = overId as TaskStatus;
      nextRank = byStatus[nextStatus].filter((t) => t.id !== taskId).length;
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (!overTask) return;
      nextStatus = overTask.status as TaskStatus;
      const columnTasks = byStatus[nextStatus].filter((t) => t.id !== taskId);
      const overIndex = columnTasks.findIndex((t) => t.id === overId);
      nextRank = overIndex < 0 ? columnTasks.length : overIndex;
    }

    startTransition(() => {
      void moveTaskAction(taskId, nextStatus, nextRank);
    });
  }

  return (
    <div className="space-y-6">
      <AddTaskForm />
      <BoardFilterBar
        filter={filter}
        totalHidden={totalHidden}
        onChange={setFilter}
      />
      {dndReady ? (
        <DndContext
          id="priora-board"
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
        >
          <div className="grid gap-4 lg:grid-cols-3">
            {BOARD_COLUMNS.map((status) => (
              <BoardColumn
                key={status}
                status={status}
                tasks={visibleByStatus[status]}
                hiddenCount={hiddenByStatus[status]}
                totalCount={byStatus[status].length}
                expandedId={expandedId}
                dragEnabled
                onToggle={(id) =>
                  setExpandedId((current) => (current === id ? null : id))
                }
              />
            ))}
          </div>
          <DragOverlay>
            {activeTask ? (
              <div className="rounded-xl border border-[var(--accent)] bg-[var(--surface)] p-3 shadow-lg">
                <p className="font-medium">{activeTask.title}</p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {BOARD_COLUMNS.map((status) => (
            <BoardColumn
              key={status}
              status={status}
              tasks={visibleByStatus[status]}
              hiddenCount={hiddenByStatus[status]}
              totalCount={byStatus[status].length}
              expandedId={expandedId}
              dragEnabled={false}
              onToggle={(id) =>
                setExpandedId((current) => (current === id ? null : id))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BoardFilterBar({
  filter,
  totalHidden,
  onChange,
}: {
  filter: BoardFilter;
  totalHidden: number;
  onChange: (next: BoardFilter) => void;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/90 px-4 py-3">
      <div className="flex flex-wrap gap-3">
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Period
          <select
            className="block h-10 min-w-40 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            value={filter.period}
            onChange={(event) =>
              onChange({
                ...filter,
                period: event.target.value as BoardPeriod,
              })
            }
          >
            {BOARD_PERIOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Priority
          <select
            className="block h-10 min-w-40 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            value={filter.priority ?? 'all'}
            onChange={(event) =>
              onChange({
                ...filter,
                priority: event.target.value as BoardPriority,
              })
            }
          >
            {BOARD_PRIORITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Show
          <select
            className="block h-10 min-w-40 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            value={String(filter.limit)}
            onChange={(event) => {
              const raw = event.target.value;
              const limit = (
                raw === 'all' ? 'all' : Number(raw)
              ) as BoardLimit;
              onChange({...filter, limit});
            }}
          >
            {BOARD_LIMIT_OPTIONS.map((option) => (
              <option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-[var(--muted)]">
        {totalHidden > 0
          ? `${totalHidden} task${totalHidden === 1 ? '' : 's'} hidden by filter`
          : 'Showing all matching tasks'}
        {' · '}
        Active cards use last update; Completed uses completion time (IST).
      </p>
    </div>
  );
}

function BoardColumn({
  status,
  tasks,
  hiddenCount,
  totalCount,
  expandedId,
  onToggle,
  dragEnabled,
}: {
  status: TaskStatus;
  tasks: BoardTask[];
  hiddenCount: number;
  totalCount: number;
  expandedId: string | null;
  onToggle: (id: string) => void;
  dragEnabled: boolean;
}) {
  if (!dragEnabled) {
    return (
      <BoardColumnShell
        status={status}
        hiddenCount={hiddenCount}
        totalCount={totalCount}
        taskCount={tasks.length}
      >
        <BoardColumnTasks
          tasks={tasks}
          totalCount={totalCount}
          expandedId={expandedId}
          onToggle={onToggle}
          dragEnabled={false}
        />
      </BoardColumnShell>
    );
  }

  return (
    <DroppableBoardColumn
      status={status}
      tasks={tasks}
      hiddenCount={hiddenCount}
      totalCount={totalCount}
      expandedId={expandedId}
      onToggle={onToggle}
    />
  );
}

function DroppableBoardColumn({
  status,
  tasks,
  hiddenCount,
  totalCount,
  expandedId,
  onToggle,
}: {
  status: TaskStatus;
  tasks: BoardTask[];
  hiddenCount: number;
  totalCount: number;
  expandedId: string | null;
  onToggle: (id: string) => void;
}) {
  const {setNodeRef, isOver} = useDroppable({id: status});

  return (
    <BoardColumnShell
      status={status}
      hiddenCount={hiddenCount}
      totalCount={totalCount}
      taskCount={tasks.length}
      setNodeRef={setNodeRef}
      isOver={isOver}
    >
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <BoardColumnTasks
          tasks={tasks}
          totalCount={totalCount}
          expandedId={expandedId}
          onToggle={onToggle}
          dragEnabled
        />
      </SortableContext>
    </BoardColumnShell>
  );
}

function BoardColumnShell({
  status,
  hiddenCount,
  totalCount,
  taskCount,
  children,
  setNodeRef,
  isOver = false,
}: {
  status: TaskStatus;
  hiddenCount: number;
  totalCount: number;
  taskCount: number;
  children: ReactNode;
  setNodeRef?: (node: HTMLElement | null) => void;
  isOver?: boolean;
}) {
  return (
    <section
      ref={setNodeRef}
      className={`min-h-[320px] rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)]/70 p-3 ${
        isOver ? 'ring-2 ring-[var(--accent)]' : ''
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <h2 className="font-[family-name:var(--font-display)] text-lg text-[var(--ink)]">
          {COLUMN_LABELS[status]}
        </h2>
        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs text-[var(--muted)]">
          {hiddenCount > 0 ? `${taskCount} of ${totalCount}` : taskCount}
        </span>
      </div>
      {children}
    </section>
  );
}

function BoardColumnTasks({
  tasks,
  totalCount,
  expandedId,
  onToggle,
  dragEnabled,
}: {
  tasks: BoardTask[];
  totalCount: number;
  expandedId: string | null;
  onToggle: (id: string) => void;
  dragEnabled: boolean;
}) {
  return (
    <div className="space-y-2">
      {tasks.length === 0 ? (
        <p className="px-1 py-8 text-center text-sm text-[var(--muted)]">
          {totalCount > 0 ? 'No tasks match this filter' : 'Drop tasks here'}
        </p>
      ) : (
        tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            expanded={expandedId === task.id}
            onToggle={() => onToggle(task.id)}
            dragEnabled={dragEnabled}
          />
        ))
      )}
    </div>
  );
}

function AddTaskForm() {
  return (
    <form
      action={createTaskAction}
      className="rounded-2xl border border-[var(--line)] bg-[var(--surface)]/90 p-4 shadow-sm"
    >
      <h2 className="font-[family-name:var(--font-display)] text-lg text-[var(--ink)]">
        Add priority
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        New items land in Todo. Drag them across the board as you work.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr] md:items-end">
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Title
          <Input name="title" required placeholder="Ship reminder flow" />
        </label>
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Notes (optional)
          <Textarea
            name="notes"
            rows={1}
            className="min-h-10"
            placeholder="Why this matters"
          />
        </label>
      </div>
      <div className="mt-3">
        <PriorityPicker name="priority" />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Reminder date (optional, IST)
          <Input type="date" name="reminderDate" />
        </label>
        <label className="space-y-1 text-xs text-[var(--muted)]">
          Reminder time (optional)
          <Input type="time" name="reminderTime" defaultValue="09:30" />
        </label>
        <Button type="submit" variant="accent">
          Add to Todo
        </Button>
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">
        Leave the date blank to skip a reminder. Time defaults to 9:30 AM IST.
      </p>
    </form>
  );
}
