import {AgentDock} from '@/components/agent-dock';
import {AppNav} from '@/components/app-nav';
import {NotificationLiveProvider} from '@/components/notification-live';
import {ReminderSweep} from '@/components/reminder-sweep';

type AppShellProps = {
  active: 'board' | 'history' | 'notifications' | 'settings';
  unreadCount: number;
  userLabel: string;
  children: React.ReactNode;
};

export function AppShell({
  active,
  unreadCount,
  userLabel,
  children,
}: AppShellProps) {
  return (
    <NotificationLiveProvider initialUnread={unreadCount}>
      <div className="min-h-screen">
        <ReminderSweep />
        <AppNav active={active} userLabel={userLabel} />
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <AgentDock />
      </div>
    </NotificationLiveProvider>
  );
}
