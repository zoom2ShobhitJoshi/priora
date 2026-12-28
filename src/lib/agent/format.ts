import {COLUMN_LABELS, type TaskStatus} from '@/lib/constants';
import {formatReminder} from '@/lib/reminder-time';
import type {CompletedPeriod} from '@/lib/agent/intents';

export type ReportTask = {
  title: string;
  notes: string | null;
  status: string;
  completedAt: Date | string | null;
};

export function formatCompletedReport(
  tasks: ReportTask[],
  meta: {period: CompletedPeriod; label: string; zone: string},
): string {
  const lines = [
    '# Completed tasks',
    '',
    `Period: ${meta.label}`,
    '',
  ];

  if (tasks.length === 0) {
    lines.push('No completed tasks in this period.');
  } else {
    tasks.forEach((task, index) => {
      lines.push(`${index + 1}. ${task.title}`);
      if (task.notes?.trim()) {
        lines.push(`   ${task.notes.trim()}`);
      }
      if (task.completedAt) {
        lines.push(
          `   Completed: ${formatReminder(new Date(task.completedAt), meta.zone)}`,
        );
      }
      lines.push('');
    });
  }

  lines.push('---');
  lines.push('Generated from Priora');
  return lines.join('\n').trimEnd() + '\n';
}

export function formatSearchReply(query: string, tasks: ReportTask[]): string {
  if (tasks.length === 0) {
    return `No tasks matched “${query}”. Try another title keyword.`;
  }

  const lines = [`Found ${tasks.length} task(s) for “${query}”:`, ''];
  for (const task of tasks) {
    const status =
      COLUMN_LABELS[task.status as TaskStatus] ?? task.status;
    lines.push(`- **${task.title}** — ${status}`);
    if (task.notes?.trim()) {
      lines.push(`  ${task.notes.trim()}`);
    }
  }
  return lines.join('\n');
}

export function formatBoardSummary(counts: {
  todo: number;
  inProgress: number;
  completed: number;
}): string {
  return [
    'Board summary',
    '',
    `- Todo: ${counts.todo}`,
    `- In Progress: ${counts.inProgress}`,
    `- Completed: ${counts.completed}`,
    '',
    'Ask for a daily, weekly, or monthly completed list when you need a CEO-ready report.',
  ].join('\n');
}
