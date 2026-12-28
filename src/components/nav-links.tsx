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
 * clicked. It is drawn in its new place and slides in from the old one, so
 * only its transform moves.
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
      to === current ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const start = from.getBoundingClientRect();
    const end = event.currentTarget.getBoundingClientRect();
    setGlide({
      from: active,
      to,
      style: {
        '--from-x': `${start.left - end.left}px`,
        '--from-scale': start.width / end.width,
      } as CSSProperties,
    });
  }

  return (
    <nav
      aria-label="Main"
      className="fixed bottom-[max(14px,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 rounded-full bg-[var(--hero)] p-1 shadow-[0_10px_34px_var(--shade),0_0_0_1px_var(--hero-line)] md:static md:translate-x-0 md:bg-transparent md:p-0 md:shadow-none"
    >
      {links.map((link) => {
        const isActive = link.key === active;
        return (
          <Link
            key={link.key}
            ref={link.key === current ? activeRef : undefined}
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
            {link.key === current ? (
              <span
                aria-hidden
                className={cn(
                  'absolute inset-0 rounded-full bg-[var(--mint)]',
                  moving && 'glide',
                )}
                style={moving?.style}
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
