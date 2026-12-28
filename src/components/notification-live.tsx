'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {ReminderAlert} from '@/lib/notification-alert';
import {nextUnreadCount} from '@/lib/notification-live-count';

type ToastState = {
  id: number;
  title: string;
  body: string;
} | null;

type NotificationLiveValue = {
  unreadCount: number;
  applyCreatedAlerts: (created: number, alerts: ReminderAlert[]) => void;
};

const NotificationLiveContext = createContext<NotificationLiveValue | null>(
  null,
);

export function useNotificationLive(): NotificationLiveValue {
  const value = useContext(NotificationLiveContext);
  if (!value) {
    throw new Error('useNotificationLive requires NotificationLiveProvider');
  }
  return value;
}

type ProviderProps = {
  initialUnread: number;
  children: ReactNode;
};

export function NotificationLiveProvider({
  initialUnread,
  children,
}: ProviderProps) {
  const [unreadCount, setUnreadCount] = useState(initialUnread);
  const [toast, setToast] = useState<ToastState>(null);

  // The server's count wins whenever it sends a new one.
  const [serverUnread, setServerUnread] = useState(initialUnread);
  if (serverUnread !== initialUnread) {
    setServerUnread(initialUnread);
    setUnreadCount(initialUnread);
  }

  useEffect(() => {
    if (!toast) {
      return;
    }
    const id = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const applyCreatedAlerts = useCallback(
    (created: number, alerts: ReminderAlert[]) => {
      setUnreadCount((current) => nextUnreadCount(current, created));
      if (alerts.length === 0) {
        return;
      }
      const first = alerts[0];
      setToast({
        id: Date.now(),
        title:
          alerts.length === 1 ? first.title : `${alerts.length} reminders`,
        body:
          alerts.length === 1
            ? first.body
            : alerts.map((alert) => alert.body).join(' · '),
      });
    },
    [],
  );

  const value = useMemo(
    () => ({unreadCount, applyCreatedAlerts}),
    [unreadCount, applyCreatedAlerts],
  );

  return (
    <NotificationLiveContext.Provider value={value}>
      {children}
      {toast ? (
        <div className="land fixed top-[calc(5rem+env(safe-area-inset-top))] right-4 z-50 max-w-[min(24rem,calc(100vw-2rem))] rounded-2xl bg-[var(--surface)] p-4 wrap-anywhere shadow-[0_18px_50px_var(--shade),0_0_0_1px_var(--line)]">
          <p className="text-xs font-semibold text-[var(--accent)]">
            {toast.title}
          </p>
          <p className="mt-1 text-sm font-medium text-[var(--ink)]">
            {toast.body}
          </p>
          <Link
            href="/notifications"
            className="mt-2 inline-block text-xs font-medium text-[var(--accent)] hover:underline"
            onClick={() => setToast(null)}
          >
            Open notifications
          </Link>
        </div>
      ) : null}
    </NotificationLiveContext.Provider>
  );
}
