'use client';

import {useState} from 'react';
import {TaskCard, type BoardTask} from '@/components/task-card';
import {formatUpcomingIst, type UpcomingGroup} from '@/lib/upcoming';

export function UpcomingList({groups}: {groups: UpcomingGroup<BoardTask>[]}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section
          key={group.key}
          aria-labelledby={`upcoming-${group.key}`}
          className="rounded-2xl bg-[var(--pale)] p-3"
        >
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <h2
              id={`upcoming-${group.key}`}
              className="text-xl text-[var(--ink)]"
            >
              {group.label}
            </h2>
            <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink)] tabular-nums">
              {group.tasks.length}
            </span>
          </div>
          <div className="space-y-2">
            {group.tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                expanded={expandedId === task.id}
                onToggle={() =>
                  setExpandedId((current) =>
                    current === task.id ? null : task.id,
                  )
                }
                dragEnabled={false}
                showHandle={false}
                formatDate={formatUpcomingIst}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
