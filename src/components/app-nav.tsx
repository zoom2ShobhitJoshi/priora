import Link from 'next/link';
import {signOut} from '@/auth';
import {UnreadNavBadge} from '@/components/unread-nav-badge';
import {Button} from '@/components/ui/button';

type AppNavProps = {
  active: 'board' | 'history' | 'notifications' | 'settings' | 'assistant';
  userLabel: string;
};

const links = [
  {href: '/board', key: 'board', label: 'Board'},
  {href: '/assistant', key: 'assistant', label: 'Agent'},
  {href: '/history', key: 'history', label: 'History'},
  {href: '/notifications', key: 'notifications', label: 'Notifications'},
  {href: '/settings', key: 'settings', label: 'Settings'},
] as const;

export function AppNav({active, userLabel}: AppNavProps) {
  return (
    <header className="border-b border-[var(--line)] bg-[var(--surface)]/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link
            href="/board"
            className="font-[family-name:var(--font-display)] text-xl tracking-tight text-[var(--ink)]"
          >
            Priora
          </Link>
          <nav className="flex flex-wrap items-center gap-1">
            {links.map((link) => (
              <Link
                key={link.key}
                href={link.href}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  active === link.key
                    ? 'bg-[var(--ink)] text-[var(--surface)]'
                    : 'text-[var(--ink-soft)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                {link.label}
                {link.key === 'notifications' ? <UnreadNavBadge /> : null}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-[var(--muted)] sm:inline">
            {userLabel}
          </span>
          <form
            action={async () => {
              'use server';
              await signOut({redirectTo: '/login'});
            }}
          >
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
