import type {Metadata} from 'next';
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
import {formatReminder} from '@/lib/reminder-time';
import {timeZoneOf} from '@/lib/user-account';

export const metadata: Metadata = {title: 'Notifications'};

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const [notifications, unread, zone] = await Promise.all([
    listNotifications(session.user.id),
    unreadNotificationCount(session.user.id),
    timeZoneOf(session.user.id),
  ]);

  return (
    <AppShell
      active="notifications"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl text-[var(--ink)] sm:text-5xl">
            Notifications
          </h1>
          <p className="mt-1 text-[var(--muted)]">
            Reminders fire into this inbox at the date and time you set.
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
        <div className="rounded-2xl bg-[var(--pale)] px-6 py-16 text-center">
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
                className={`rounded-2xl p-5 wrap-anywhere ${
                  unreadItem
                    ? 'bg-[var(--surface)] shadow-[inset_0_0_0_2px_var(--accent)]'
                    : 'bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--line)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        unreadItem
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {item.type === 'REMINDER' ? 'Reminder' : item.type}
                      {unreadItem ? ', unread' : ', read'}
                    </p>
                    <p className="mt-1 font-semibold text-[var(--ink)]">
                      {item.body}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {formatReminder(item.createdAt, zone)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.taskId ? (
                    <Link
                      href="/board"
                      className="inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold whitespace-nowrap shadow-[inset_0_0_0_1px_var(--edge)] pointer-coarse:h-11 hover:bg-[var(--pale)]"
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
                      <Button type="submit" size="sm" variant="outline">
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
