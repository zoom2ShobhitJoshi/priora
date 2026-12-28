import type {Metadata} from 'next';
import {auth} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {UpcomingList} from '@/components/upcoming-list';
import {withDeletedEvents} from '@/lib/calendar/sync';
import {unreadNotificationCount} from '@/lib/notifications';
import {listUpcomingTasks} from '@/lib/tasks';
import {groupUpcoming} from '@/lib/upcoming';
import {clockOf} from '@/lib/user-account';
import {redirect} from 'next/navigation';

export const metadata: Metadata = {title: 'Upcoming'};

export default async function UpcomingPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;
  const [tasks, unread] = await Promise.all([
    listUpcomingTasks(userId).then((list) => withDeletedEvents(userId, list)),
    unreadNotificationCount(userId),
  ]);
  const groups = groupUpcoming(tasks, await clockOf(userId));

  return (
    <AppShell
      active="upcoming"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6">
        <h1 className="text-4xl text-[var(--ink)] sm:text-5xl">Upcoming</h1>
        <p className="mt-1 text-[var(--muted)]">
          Open tasks with a reminder, soonest first.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl bg-[var(--pale)] px-6 py-16 text-center">
          <p className="text-[var(--ink)]">Nothing scheduled.</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Add a task with a date, or open a card on the board and set a
            reminder.
          </p>
        </div>
      ) : (
        <UpcomingList groups={groups} />
      )}
    </AppShell>
  );
}
