import {AgentDock} from '@/components/agent-dock';
import {AppNav} from '@/components/app-nav';
import {CalendarSync} from '@/components/calendar-sync';
import type {NavKey} from '@/components/nav-links';
import {NotificationLiveProvider} from '@/components/notification-live';
import {ReminderSweep} from '@/components/reminder-sweep';
import {TimeZoneProvider} from '@/components/time-zone';
import {nextReminderAt} from '@/lib/notifications';
import {requireUserId} from '@/lib/session';
import {findAccount} from '@/lib/user-account';

type AppShellProps = {
  active: NavKey;
  unreadCount: number;
  userLabel: string;
  children: React.ReactNode;
};

export async function AppShell({
  active,
  unreadCount,
  userLabel,
  children,
}: AppShellProps) {
  const userId = await requireUserId();
  const [next, account] = await Promise.all([
    nextReminderAt(userId),
    findAccount(userId),
  ]);
  return (
    <TimeZoneProvider saved={account?.timeZone ?? null}>
      <NotificationLiveProvider initialUnread={unreadCount}>
        <div className="min-h-screen">
          <ReminderSweep nextReminder={next?.toISOString() ?? null} />
          <AppNav active={active} userLabel={userLabel} />
          <main className="mx-auto max-w-6xl pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(10rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
            {/* Its height is fixed, so a notice never pushes the page down. */}
            <div className="flex h-16 items-center md:h-12">
              <CalendarSync hideReconnect={active === 'settings'} />
            </div>
            {children}
          </main>
          <AgentDock />
        </div>
      </NotificationLiveProvider>
    </TimeZoneProvider>
  );
}
