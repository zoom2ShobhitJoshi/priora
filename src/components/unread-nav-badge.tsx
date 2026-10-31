'use client';

import {useNotificationLive} from '@/components/notification-live';

export function UnreadNavBadge() {
  const {unreadCount} = useNotificationLive();
  if (unreadCount <= 0) {
    return null;
  }
  return (
    <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-white">
      {unreadCount}
    </span>
  );
}
