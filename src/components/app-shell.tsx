import {AgentDock} from '@/components/agent-dock';
import {AppNav} from '@/components/app-nav';
import {CalendarSync} from '@/components/calendar-sync';
import type {NavKey} from '@/components/nav-links';
import {NotificationLiveProvider} from '@/components/notification-live';
import {ReminderSweep} from '@/components/reminder-sweep';

type AppShellProps = {
  active: NavKey;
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
        <main className="mx-auto max-w-6xl px-4 pt-10 pb-40">
          <CalendarSync hideReconnect={active === 'settings'} />
          {children}
        </main>
        <AgentDock />
      </div>
    </NotificationLiveProvider>
  );
}
