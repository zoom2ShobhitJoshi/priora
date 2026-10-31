/** Live nav badge: fold newly fired reminders into the unread count. */
export function nextUnreadCount(current: number, created: number): number {
  if (created <= 0) {
    return current;
  }
  return current + created;
}
