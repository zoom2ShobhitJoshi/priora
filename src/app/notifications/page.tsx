import Link from 'next/link';
import {redirect} from 'next/navigation';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/app/actions/notifications';
import {moveTaskAction} from '@/app/actions/tasks';
import {auth} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {Button} from '@/components/ui/button';
import {TASK_STATUS} from '@/lib/constants';
import {
  listNotifications,
  unreadNotificationCount,
} from '@/lib/notifications';
import {formatReminderIst} from '@/lib/reminder-time';

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const [notifications, unread] = await Promise.all([
    listNotifications(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);

  return (
    <AppShell
      active="notifications"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--ink)]">
            Notifications
          </h1>
          <p className="mt-1 text-[var(--muted)]">
            Reminders fire into this inbox at the date and time you set (IST).
          </p>
        </div>
        {unread > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="outline" size="sm">
              Mark all read
            </Button>
          </form>
        ) : null}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)]/70 px-6 py-16 text-center">
          <p className="text-[var(--ink)]">No notifications yet.</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Set a reminder on a Todo or In Progress card to get notified here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {notifications.map((item) => {
            const unreadItem = !item.readAt;
            return (
              <li
                key={item.id}
                className={`rounded-xl border px-4 py-3 ${
                  unreadItem
                    ? 'border-[var(--accent)]/40 bg-[var(--surface)]'
                    : 'border-[var(--line)] bg-[var(--surface)]/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
                      {item.type}
                      {unreadItem ? ' · unread' : ' · read'}
                    </p>
                    <p className="mt-1 font-medium text-[var(--ink)]">
                      {item.body}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {formatReminderIst(item.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.taskId ? (
                    <Link
                      href="/board"
                      className="inline-flex h-8 items-center rounded-md border border-[var(--line)] px-3 text-xs hover:bg-[var(--surface-muted)]"
                    >
                      Open on board
                    </Link>
                  ) : null}
                  {item.taskId &&
                  item.task &&
                  (item.task.status === TASK_STATUS.TODO ||
                    item.task.status === TASK_STATUS.IN_PROGRESS) ? (
                    <form
                      action={moveTaskAction.bind(
                        null,
                        item.taskId,
                        TASK_STATUS.COMPLETED,
                        0,
                      )}
                    >
                      <Button type="submit" size="sm" variant="accent">
                        Mark completed
                      </Button>
                    </form>
                  ) : null}
                  {unreadItem ? (
                    <form action={markNotificationReadAction.bind(null, item.id)}>
                      <Button type="submit" size="sm" variant="ghost">
                        Mark read
                      </Button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
