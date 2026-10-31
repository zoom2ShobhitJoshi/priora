export type ReminderAlert = {
  title: string;
  body: string;
};

export function shouldPlayReminderSound(createdCount: number): boolean {
  return createdCount > 0;
}

export function browserNotificationFromAlerts(
  alerts: ReminderAlert[],
): {title: string; body: string} | null {
  if (alerts.length === 0) {
    return null;
  }
  if (alerts.length === 1) {
    return {title: alerts[0].title, body: alerts[0].body};
  }
  return {
    title: `${alerts.length} reminders`,
    body: alerts.map((alert) => alert.body).join(' · '),
  };
}
