'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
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
import {TASK_ACTION_FAILED, useTaskAction} from '@/components/use-task-action';
import {useAutoClear} from '@/components/use-auto-clear';
import {useSpeechInput} from '@/components/use-speech-input';
import {useTimeZone} from '@/components/time-zone';
import {VoiceWave} from '@/components/voice-wave';
import {TaskCard, type BoardTask} from '@/components/task-card';
import {Button} from '@/components/ui/button';
import {Select} from '@/components/ui/select';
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
import {combineDateAndTime, formatReminder} from '@/lib/reminder-time';
import {PRIORITY_LABELS} from '@/lib/priority';
import {dropIndex} from '@/lib/task-order';
import {
  BOARD_COLUMNS,
  COLUMN_LABELS,
  type TaskStatus,
} from '@/lib/constants';
import {messageMs} from '@/lib/message-time';
import {fitTask, SENTENCE_MAX} from '@/lib/text-limits';

const FILTER_STORAGE_KEY = 'priora.boardFilter';

type KanbanBoardProps = {
  tasks: BoardTask[];
};

export function KanbanBoard({tasks}: KanbanBoardProps) {
  const zone = useTimeZone();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [landingId, setLandingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<BoardFilter>(DEFAULT_BOARD_FILTER);
  const [filterReady, setFilterReady] = useState(false);
  const [dndReady, setDndReady] = useState(false);
  const {failed, run} = useTaskAction();
  const [droppedId, setDroppedId] = useState<string | null>(null);
  const failedId = failed ? droppedId : null;
  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FILTER_STORAGE_KEY);
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is readable only after the first render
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
      {now: new Date(), zone},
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
  }, [tasks, filter, zone]);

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
    if (overId === taskId) return;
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
      nextRank = dropIndex(
        byStatus[nextStatus].map((t) => t.id),
        overId,
      );
    }

    setDroppedId(taskId);
    void run(() => moveTaskAction(taskId, nextStatus, nextRank));
  }

  return (
    <div className="space-y-6">
      <AddTaskForm onLand={setLandingId} />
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
                landingId={landingId}
                failedId={failedId}
                dragEnabled
                onToggle={(id) =>
                  setExpandedId((current) => (current === id ? null : id))
                }
              />
            ))}
          </div>
          <DragOverlay>
            {activeTask ? (
              <div className="rotate-2 rounded-xl bg-[var(--surface)] p-3 shadow-[0_18px_50px_var(--shade),0_0_0_1px_var(--line)]">
                <p className="font-semibold wrap-anywhere">{activeTask.title}</p>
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
              landingId={null}
              failedId={failedId}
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
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
        <label className="min-w-0 space-y-1 text-xs text-[var(--muted)]">
          Period
          <Select
            className="sm:min-w-40"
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
          </Select>
        </label>
        <label className="min-w-0 space-y-1 text-xs text-[var(--muted)]">
          Priority
          <Select
            className="sm:min-w-40"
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
          </Select>
        </label>
        <label className="col-span-2 space-y-1 text-xs text-[var(--muted)]">
          Show
          <Select
            className="sm:min-w-40"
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
          </Select>
        </label>
      </div>
      <p className="text-xs text-[var(--muted)]">
        {totalHidden > 0
          ? `${totalHidden} task${totalHidden === 1 ? '' : 's'} hidden by filter`
          : 'Showing all matching tasks'}
        {' · '}
        Active cards use last update; Completed uses completion time.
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
  landingId,
  failedId,
  onToggle,
  dragEnabled,
}: {
  status: TaskStatus;
  tasks: BoardTask[];
  hiddenCount: number;
  totalCount: number;
  expandedId: string | null;
  landingId: string | null;
  failedId: string | null;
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
          landingId={landingId}
          failedId={failedId}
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
      landingId={landingId}
      failedId={failedId}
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
  landingId,
  failedId,
  onToggle,
}: {
  status: TaskStatus;
  tasks: BoardTask[];
  hiddenCount: number;
  totalCount: number;
  expandedId: string | null;
  landingId: string | null;
  failedId: string | null;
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
          landingId={landingId}
          failedId={failedId}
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
      className={`min-h-[320px] rounded-2xl bg-[var(--pale)] p-3 transition-shadow ${
        isOver ? 'ring-2 ring-[var(--accent)]' : ''
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl text-[var(--ink)]">
          {COLUMN_LABELS[status]}
        </h2>
        <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink)] tabular-nums">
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
  landingId,
  failedId,
  onToggle,
  dragEnabled,
}: {
  tasks: BoardTask[];
  totalCount: number;
  expandedId: string | null;
  landingId: string | null;
  failedId: string | null;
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
            landing={landingId === task.id}
            moveFailed={failedId === task.id}
            dragEnabled={dragEnabled}
          />
        ))
      )}
    </div>
  );
}

/** The button gives way to a progress bar while Priora works, then returns. */
function AddButton({pending}: {pending: boolean}) {
  return (
    <button
      type="submit"
      aria-label={pending ? 'Working' : 'Add'}
      disabled={pending}
      className="relative h-11 w-16 shrink-0 rounded-full text-sm font-semibold text-[var(--on-mint)] sm:w-20"
    >
      <span
        className={`absolute inset-0 grid place-items-center rounded-full bg-[var(--mint)] transition-[opacity,scale] duration-300 ${
          pending ? 'scale-y-25 opacity-0' : ''
        }`}
      >
        Add
      </span>
      <span
        aria-hidden
        className={`absolute inset-x-0 top-1/2 -mt-[5px] h-2.5 overflow-hidden rounded-full bg-[var(--surface-muted)] transition-opacity duration-300 ${
          pending ? '' : 'opacity-0'
        }`}
      >
        {pending ? (
          <span className="slide-bar absolute inset-y-0 left-0 w-2/5 rounded-full bg-[var(--mint)]" />
        ) : null}
      </span>
    </button>
  );
}

type CaptureNotice =
  | {kind: 'text'; text: string}
  | {kind: 'error'; text: string}
  | {kind: 'undo'; text: string; taskId: string}
  | {kind: 'ampm-create'; draft: DictatedTaskDraft}
  | {kind: 'ampm-change'; change: SpokenChangeDraft};

/** The am or pm question waits for its answer. */
function noticeMs(notice: CaptureNotice | null): number | null {
  if (notice?.kind === 'undo') {
    return 3_000;
  }
  return notice?.kind === 'text' || notice?.kind === 'error'
    ? messageMs(notice.text)
    : null;
}

function AddTaskForm({onLand}: {onLand: (taskId: string) => void}) {
  const router = useRouter();
  const zone = useTimeZone();
  const [line, setLine] = useState('');
  const [notice, setNotice] = useState<CaptureNotice | null>(null);
  const noticeHold = useAutoClear(notice, noticeMs(notice), () =>
    setNotice(null),
  );
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);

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
      const intent = parseAgentIntent(text, {now: new Date(), zone});
      if (intent.type === 'move' || intent.type === 'reschedule') {
        const reply = await askTaskAgentAction(text);
        await finishChange({text: reply.text, change: reply.change});
        return;
      }
      const draft =
        intent.type === 'create'
          ? intent.draft
          : parseTaskFormDictation(text, {now: new Date(), zone});
      await saveDictation(draft);
    } catch {
      setNotice({kind: 'error', text: TASK_ACTION_FAILED});
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function saveDictation(draft: DictatedTaskDraft | null) {
    if (!draft?.title.trim()) {
      setNotice({
        kind: 'error',
        text: 'I did not hear a task. Say one, or name a card to move.',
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
    onLand(created.id);
    setNotice({kind: 'undo', text: addedLine(draft, zone), taskId: created.id});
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
    if (change.kind === 'move') {
      onLand(change.taskId);
    }
    setNotice({kind: 'text', text: changeLine(change, zone)});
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
        {now: new Date(), zone},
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
      onLand(created.id);
      setNotice({kind: 'undo', text: addedLine(next, zone), taskId: created.id});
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
      {now: new Date(), zone},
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
    } catch {
      setNotice({kind: 'error', text: TASK_ACTION_FAILED});
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const speech = useSpeechInput({
    screen: 'board',
    onPartial: setLine,
    onFinal: (text) => {
      setLine(text);
      void run(text);
    },
  });

  return (
    <div>
      <form
        className="on-hero rounded-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          speech.stop({discard: true});
          if (!line.trim() && !pending) {
            setNotice({
              kind: 'error',
              text: 'Nothing to add yet. Type a task, or press the microphone and say it.',
            });
            input.current?.focus();
            return;
          }
          void run(line);
        }}
      >
        <div className="flex items-center gap-2 py-3 pr-3 pl-4 sm:gap-3 sm:pl-5">
          <VoiceWave on={speech.listening} />
          <input
            ref={input}
            aria-label="Tell Priora"
            aria-describedby="add-message"
            value={line}
            readOnly={speech.listening}
            maxLength={SENTENCE_MAX}
            onChange={(event) => {
              setLine(event.target.value);
              if (notice?.kind === 'error') {
                setNotice(null);
              }
            }}
            placeholder="Add a task, move one, or set a reminder"
            className="h-11 min-w-0 flex-1 rounded-md bg-transparent text-base text-ellipsis text-[var(--ink)] sm:text-lg placeholder:text-[var(--muted)]"
          />
          <button
            type="button"
            aria-label={speech.listening ? 'Stop listening' : 'Talk'}
            disabled={pending}
            onClick={speech.toggle}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-200 active:scale-95 ${
              speech.listening
                ? 'bg-[var(--mint)] text-[var(--on-mint)]'
                : 'bg-[var(--surface-muted)] text-[var(--ink)]'
            }`}
          >
            <Mic className="h-4 w-4" />
          </button>
          <AddButton pending={pending} />
        </div>
      </form>
      {/* Two lines are always kept free, so a message does not move the board. */}
      <div
        id="add-message"
        className="mt-2 -mb-4 flex min-h-11 flex-col justify-center gap-1"
      >
        {speech.listening ? (
          <p className="text-xs text-[var(--muted)]">Listening</p>
        ) : null}
        {speech.error ? (
          <p role="alert" className="text-sm text-[var(--danger)]">
            {speech.error}
          </p>
        ) : null}
        {notice ? (
          <div
            {...noticeHold}
            className="flex items-center gap-2 text-sm text-[var(--ink)]"
          >
            <p
              role={notice.kind === 'error' ? 'alert' : 'status'}
              className={`min-w-0 wrap-anywhere whitespace-pre-wrap ${
                notice.kind === 'error' ? 'text-[var(--danger)]' : ''
              }`}
            >
              {'text' in notice
                ? notice.text
                : 'Choose am or pm.'}
            </p>
            {notice.kind === 'undo' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  deleteTaskAction(notice.taskId).then(
                    () => {
                      setNotice(null);
                      router.refresh();
                    },
                    () => setNotice({kind: 'error', text: TASK_ACTION_FAILED}),
                  );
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
    </div>
  );
}

function addedLine(draft: DictatedTaskDraft, zone: string): string {
  const bits = [fitTask(draft.title).title];
  if (draft.priority !== 'MEDIUM') {
    bits.push(PRIORITY_LABELS[draft.priority]);
  }
  if (draft.reminderDate && draft.reminderTime) {
    bits.push(
      formatReminder(
        combineDateAndTime(draft.reminderDate, draft.reminderTime, zone),
        zone,
      ),
    );
  }
  const line = `Added ${bits.join(' · ')}`;
  if (draft.warnings.includes('skipped_date')) {
    return `${line}. I left out a date I could not read.`;
  }
  return line;
}

function changeLine(change: SpokenChangeDraft, zone: string): string {
  if (change.kind === 'move' && change.status) {
    return `Moved ${change.title} to ${COLUMN_LABELS[change.status]}.`;
  }
  if (change.reminderDate && change.reminderTime) {
    const when = formatReminder(
      combineDateAndTime(change.reminderDate, change.reminderTime, zone),
      zone,
    );
    return `Reminder set on ${change.title} for ${when}.`;
  }
  return `Updated ${change.title}.`;
}
