import type {Metadata} from 'next';
import Link from 'next/link';
import {auth} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {HoldToDelete} from '@/components/hold-to-delete';
import {COLUMN_LABELS, TASK_STATUS} from '@/lib/constants';
import {unreadNotificationCount} from '@/lib/notifications';
import {listHistoryPage, parsePage} from '@/lib/tasks';
import {formatReminder} from '@/lib/reminder-time';
import {timeZoneOf} from '@/lib/user-account';
import {redirect} from 'next/navigation';

export const metadata: Metadata = {title: 'History'};

export default async function HistoryPage({
  searchParams,
}: {
  searchParams?: Promise<{page?: string | string[]}>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const wanted = parsePage((await searchParams)?.page);
  const [{tasks, page, pages, total}, unread, zone] = await Promise.all([
    listHistoryPage(session.user.id, wanted),
    unreadNotificationCount(session.user.id),
    timeZoneOf(session.user.id),
  ]);

  return (
    <AppShell
      active="history"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6">
        <h1 className="text-4xl text-[var(--ink)] sm:text-5xl">
          History
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Completed work and items marked not required.
        </p>
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-2xl bg-[var(--pale)] px-6 py-16 text-center">
          <p className="text-[var(--ink)]">No archived tasks yet.</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Complete a card or mark it not required to see it here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="rounded-2xl bg-[var(--surface)] p-5 wrap-anywhere shadow-[0_0_0_1px_var(--line)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[var(--ink)]">{task.title}</p>
                  {task.notes ? (
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      {task.notes}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    task.status === TASK_STATUS.COMPLETED
                      ? 'bg-[var(--mint)] text-[var(--on-mint)]'
                      : 'bg-[var(--surface-muted)] text-[var(--ink)]'
                  }`}
                >
                  {COLUMN_LABELS[task.status as keyof typeof COLUMN_LABELS]}
                </span>
              </div>
              {task.completedAt ? (
                <p className="mt-2 text-xs text-[var(--muted)]">
                  {formatReminder(task.completedAt, zone)}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <HoldToDelete taskId={task.id} title={task.title} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav
          aria-label="History pages"
          className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm"
        >
          <span>
            <PageLink page={page - 1} pages={pages} label="Newer" />
          </span>
          <p className="text-center text-[var(--muted)] tabular-nums">
            Page {page} of {pages}
            <span className="max-sm:hidden"> · {total} tasks</span>
          </p>
          <span className="text-right">
            <PageLink page={page + 1} pages={pages} label="Older" />
          </span>
        </nav>
      ) : null}
    </AppShell>
  );
}

/** Its place stays empty at either end, so the other link does not move. */
function PageLink({
  page,
  pages,
  label,
}: {
  page: number;
  pages: number;
  label: string;
}) {
  if (page < 1 || page > pages) {
    return null;
  }
  return (
    <Link
      href={page === 1 ? '/history' : `/history?page=${page}`}
      className="inline-flex h-10 items-center rounded-lg px-4 font-semibold whitespace-nowrap shadow-[inset_0_0_0_1px_var(--edge)] pointer-coarse:h-11 hover:bg-[var(--pale)]"
    >
      {label}
    </Link>
  );
}
