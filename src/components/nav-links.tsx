'use client';

import Link from 'next/link';
import {useRef, useState, type CSSProperties, type MouseEvent} from 'react';
import {UnreadNavBadge} from '@/components/unread-nav-badge';
import {cn} from '@/lib/utils';

export type NavKey =
  | 'board'
  | 'upcoming'
  | 'history'
  | 'notifications'
  | 'settings';

const links: Array<{
  href: string;
  key: NavKey;
  label: string;
  /** Used on phones, where five full labels do not fit. */
  short?: string;
}> = [
  {href: '/board', key: 'board', label: 'Board'},
  {href: '/upcoming', key: 'upcoming', label: 'Upcoming'},
  {href: '/history', key: 'history', label: 'History'},
  {
    href: '/notifications',
    key: 'notifications',
    label: 'Notifications',
    short: 'Alerts',
  },
  {href: '/settings', key: 'settings', label: 'Settings'},
];

type Glide = {from: NavKey; to: NavKey; style: CSSProperties};

/**
 * The pill sits on the current page and glides to a link as soon as it is
 * clicked. Its front edge moves first and the back catches up.
 */
export function NavLinks({active}: {active: NavKey}) {
  const activeRef = useRef<HTMLAnchorElement>(null);
  const [glide, setGlide] = useState<Glide | null>(null);
  const moving = glide?.from === active ? glide : null;
  const current = moving?.to ?? active;

  function onClick(event: MouseEvent<HTMLAnchorElement>, to: NavKey) {
    const from = activeRef.current;
    if (
      !from ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const start = from.getBoundingClientRect();
    const end = event.currentTarget.getBoundingClientRect();
    const right = end.left > start.left;
    const ease = 'cubic-bezier(.3,1.1,.5,1)';
    setGlide({
      from: active,
      to,
      style: {
        left: end.left - start.left,
        right: start.right - end.right,
        transition:
          `left ${right ? 420 : 220}ms ${ease}, ` +
          `right ${right ? 220 : 420}ms ${ease}`,
      },
    });
  }

  return (
    <nav
      aria-label="Main"
      className="fixed bottom-[max(14px,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 rounded-full bg-[#03110d] p-1 shadow-[0_10px_34px_#0007,0_0_0_1px_#2f6350] md:static md:translate-x-0 md:bg-transparent md:p-0 md:shadow-none"
    >
      {links.map((link) => {
        const isActive = link.key === active;
        return (
          <Link
            key={link.key}
            ref={isActive ? activeRef : undefined}
            href={link.href}
            aria-current={isActive ? 'page' : undefined}
            onClick={(event) => onClick(event, link.key)}
            className={cn(
              'relative flex min-h-11 items-center rounded-full px-1.5 text-[13px] whitespace-nowrap transition-colors duration-[250ms] min-[360px]:px-2 min-[430px]:px-2.5 min-[430px]:text-sm md:px-3 lg:px-4 lg:text-base',
              link.key === current
                ? 'font-semibold text-[var(--on-mint)]'
                : 'text-white',
            )}
          >
            {isActive ? (
              <span
                aria-hidden
                className="absolute inset-y-0 rounded-full bg-[var(--mint)]"
                style={moving?.style ?? {left: 0, right: 0}}
              />
            ) : null}
            <span className="relative z-10 flex items-center">
              {link.short ? (
                <>
                  <span className="md:hidden">{link.short}</span>
                  <span className="hidden md:inline">{link.label}</span>
                </>
              ) : (
                link.label
              )}
              {link.key === 'notifications' ? <UnreadNavBadge /> : null}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
