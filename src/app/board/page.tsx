import type {Metadata} from 'next';
import {auth} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {KanbanBoard} from '@/components/kanban-board';
import {withDeletedEvents} from '@/lib/calendar/sync';
import {unreadNotificationCount} from '@/lib/notifications';
import {listBoardTasks} from '@/lib/tasks';
import {redirect} from 'next/navigation';

export const metadata: Metadata = {title: 'Board'};

export default async function BoardPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;
  const [tasks, unread] = await Promise.all([
    listBoardTasks(userId).then((list) => withDeletedEvents(userId, list)),
    unreadNotificationCount(userId),
  ]);

  return (
    <AppShell
      active="board"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6">
        <h1 className="text-4xl text-[var(--ink)] sm:text-5xl">
          Board
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Drag cards between Todo, In Progress, and Completed. Use period and
          count filters to keep the board focused. Reminders default to 9:30
          AM.
        </p>
      </div>
      <KanbanBoard tasks={tasks} />
    </AppShell>
  );
}
