import {auth} from '@/auth';
import {AppShell} from '@/components/app-shell';
import {TaskAgentChat} from '@/components/task-agent-chat';
import {unreadNotificationCount} from '@/lib/notifications';
import {redirect} from 'next/navigation';

export default async function AssistantPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const unread = await unreadNotificationCount(session.user.id);

  return (
    <AppShell
      active="assistant"
      unreadCount={unread}
      userLabel={session.user.name || session.user.email || 'You'}
    >
      <div className="mb-6">
        <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--ink)]">
          Task agent
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Ask about your board in plain language. Completed lists are formatted
          so you can copy and share them with your CEO.
        </p>
      </div>
      <TaskAgentChat />
    </AppShell>
  );
}
