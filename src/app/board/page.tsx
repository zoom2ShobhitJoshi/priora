import {auth} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {KanbanBoard} from '@/components/kanban-board';
import {unreadNotificationCount} from '@/lib/notifications';
import {listBoardTasks} from '@/lib/tasks';
import {redirect} from 'next/navigation';

export default async function BoardPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const [tasks, unread] = await Promise.all([
    listBoardTasks(session.user.id),
    unreadNotificationCount(session.user.id),
  ]);

  return (
    <AppShell
      active="board"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6">
        <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--ink)]">
          Board
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Drag cards between Todo, In Progress, and Completed. Use period and
          count filters to keep the board focused. Reminders default to 9:30 AM
          IST.
        </p>
      </div>
      <KanbanBoard tasks={tasks} />
    </AppShell>
  );
}
