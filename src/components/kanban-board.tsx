'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import {useRouter} from 'next/navigation';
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
import {Mic} from 'lucide-react';
import {askTaskAgentAction} from '@/app/actions/agent';
import {interpretSpokenAction} from '@/app/actions/speech';
import {
  applySpokenChangeAction,
  createDictatedTaskAction,
  deleteTaskAction,
  moveTaskAction,
} from '@/app/actions/tasks';
import {useSpeechInput} from '@/components/use-speech-input';
import {TaskCard, type BoardTask} from '@/components/task-card';
import {Button} from '@/components/ui/button';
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
import {parseAgentIntent} from '@/lib/agent/intents';
import {
  parseTaskFormDictation,
  resolveAmbiguousSchedule,
  type DictatedTaskDraft,
} from '@/lib/agent/dictate';
import type {SpokenChangeDraft} from '@/lib/agent/spoken-change';
import {combineIstDateAndTime, formatReminderIst} from '@/lib/reminder-time';
import {PRIORITY_LABELS} from '@/lib/priority';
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

type CaptureNotice =
  | {kind: 'text'; text: string}
  | {kind: 'undo'; text: string; taskId: string}
  | {kind: 'ampm-create'; draft: DictatedTaskDraft}
  | {kind: 'ampm-change'; change: SpokenChangeDraft};

function AddTaskForm() {
  const router = useRouter();
  const [line, setLine] = useState('');
  const [notice, setNotice] = useState<CaptureNotice | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function run(raw: string) {
    const text = raw.trim();
    if (!text || busy.current) {
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      const heard = await interpretSpokenAction(text);
      if (heard.kind === 'change') {
        await finishChange(heard);
        return;
      }
      if (heard.kind === 'create') {
        await saveDictation(heard.draft);
        return;
      }
      const intent = parseAgentIntent(text);
      if (intent.type === 'move' || intent.type === 'reschedule') {
        const reply = await askTaskAgentAction(text);
        await finishChange({text: reply.text, change: reply.change});
        return;
      }
      const draft =
        intent.type === 'create'
          ? intent.draft
          : parseTaskFormDictation(text, new Date());
      await saveDictation(draft);
    } catch {
      setNotice({kind: 'text', text: 'That did not go through. Try again.'});
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function saveDictation(draft: DictatedTaskDraft | null) {
    if (!draft?.title.trim()) {
      setNotice({
        kind: 'text',
        text: 'Say a task, or name a card to move.',
      });
      return;
    }
    if (draft.warnings.includes('missing_ampm') && !draft.reminderTime) {
      setNotice({kind: 'ampm-create', draft});
      return;
    }
    const created = await createDictatedTaskAction({
      title: draft.title,
      notes: draft.notes || undefined,
      priority: draft.priority,
      reminderDate: draft.reminderDate || undefined,
      reminderTime: draft.reminderTime || undefined,
    });
    setLine('');
    setNotice({kind: 'undo', text: addedLine(draft), taskId: created.id});
    router.refresh();
  }

  async function finishChange(heard: {
    text: string;
    change?: SpokenChangeDraft;
  }) {
    const change = heard.change;
    if (!change) {
      setLine('');
      setNotice({kind: 'text', text: heard.text});
      return;
    }
    if (change.warnings.includes('missing_ampm') && !change.reminderTime) {
      setNotice({kind: 'ampm-change', change});
      return;
    }
    await applyChange(change);
  }

  async function applyChange(change: SpokenChangeDraft) {
    await applySpokenChangeAction({
      taskId: change.taskId,
      kind: change.kind,
      status: change.status,
      reminderDate: change.reminderDate ?? undefined,
      reminderTime: change.reminderTime ?? undefined,
    });
    setLine('');
    setNotice({kind: 'text', text: changeLine(change)});
    router.refresh();
  }

  async function chooseAmpm(ampm: 'am' | 'pm') {
    if (!notice || busy.current) {
      return;
    }
    busy.current = true;
    setPending(true);
    try {
    if (notice.kind === 'ampm-create') {
      const draft = notice.draft;
      if (!draft.ambiguousTime) {
        return;
      }
      const resolved = resolveAmbiguousSchedule(
        draft.reminderDate,
        draft.ambiguousTime,
        ampm,
        new Date(),
      );
      const next = {
        ...draft,
        reminderDate: resolved.reminderDate,
        reminderTime: resolved.reminderTime,
        ambiguousTime: null,
        warnings: draft.warnings.filter((warning) => warning !== 'missing_ampm'),
      };
      const created = await createDictatedTaskAction({
        title: next.title,
        notes: next.notes || undefined,
        priority: next.priority,
        reminderDate: next.reminderDate || undefined,
        reminderTime: next.reminderTime || undefined,
      });
      setLine('');
      setNotice({kind: 'undo', text: addedLine(next), taskId: created.id});
      router.refresh();
      return;
    }
    if (notice.kind !== 'ampm-change' || !notice.change.ambiguousTime) {
      return;
    }
    const resolved = resolveAmbiguousSchedule(
      notice.change.reminderDate,
      notice.change.ambiguousTime,
      ampm,
      new Date(),
    );
    await applyChange({
      ...notice.change,
      reminderDate: resolved.reminderDate,
      reminderTime: resolved.reminderTime,
      ambiguousTime: null,
      warnings: notice.change.warnings.filter(
        (warning) => warning !== 'missing_ampm',
      ),
    });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const speech = useSpeechInput({
    onPartial: setLine,
    onFinal: (text) => {
      setLine(text);
      void run(text);
    },
  });

  return (
    <div>
      <form
        className="rounded-full border border-[var(--line)] bg-[var(--surface)] shadow-sm"
        onSubmit={(event) => {
          event.preventDefault();
          speech.stop({discard: true});
          void run(line);
        }}
      >
        <label className="flex items-center gap-2 pr-1.5 pl-4">
          <span className="sr-only">Tell Priora</span>
          <input
            value={line}
            readOnly={speech.listening}
            onChange={(event) => setLine(event.target.value)}
            placeholder="Add a task, move one, or set a reminder"
            className="h-12 min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
          />
          {speech.supported ? (
            <button
              type="button"
              aria-label={speech.listening ? 'Stop listening' : 'Talk'}
              disabled={pending}
              onClick={speech.toggle}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                speech.listening
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--ink)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
          ) : null}
        </label>
      </form>
      {speech.listening ? (
        <p className="mt-2 px-4 text-xs text-[var(--muted)]">Listening</p>
      ) : null}
      {speech.error ? (
        <p className="mt-2 px-4 text-xs text-[var(--accent)]">{speech.error}</p>
      ) : null}
      {notice ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 px-4 text-sm text-[var(--ink)]">
          <p className="whitespace-pre-wrap">
            {notice.kind === 'text' || notice.kind === 'undo'
              ? notice.text
              : 'Choose am or pm.'}
          </p>
          {notice.kind === 'undo' ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void deleteTaskAction(notice.taskId).then(() => {
                  setNotice(null);
                  router.refresh();
                });
              }}
            >
              Undo
            </Button>
          ) : null}
          {notice.kind === 'ampm-create' || notice.kind === 'ampm-change' ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void chooseAmpm('am')}
              >
                AM
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void chooseAmpm('pm')}
              >
                PM
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function addedLine(draft: DictatedTaskDraft): string {
  const bits = [draft.title];
  if (draft.priority !== 'MEDIUM') {
    bits.push(PRIORITY_LABELS[draft.priority]);
  }
  if (draft.reminderDate && draft.reminderTime) {
    bits.push(
      formatReminderIst(
        combineIstDateAndTime(draft.reminderDate, draft.reminderTime),
      ),
    );
  }
  const line = `Added ${bits.join(' · ')}`;
  if (draft.warnings.includes('skipped_date')) {
    return `${line}. I left out a date I could not read.`;
  }
  return line;
}

function changeLine(change: SpokenChangeDraft): string {
  if (change.kind === 'move' && change.status) {
    return `Moved ${change.title} to ${COLUMN_LABELS[change.status]}.`;
  }
  if (change.reminderDate && change.reminderTime) {
    const when = formatReminderIst(
      combineIstDateAndTime(change.reminderDate, change.reminderTime),
    );
    return `Reminder set on ${change.title} for ${when}.`;
  }
  return `Updated ${change.title}.`;
}
