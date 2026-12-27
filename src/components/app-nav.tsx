import Link from 'next/link';
import {signOut} from '@/auth';
import {NavLinks, type NavKey} from '@/components/nav-links';
import {ThemeToggle} from '@/components/theme-toggle';
import {Button} from '@/components/ui/button';

type AppNavProps = {
  active: NavKey;
  userLabel: string;
};

export function AppNav({active, userLabel}: AppNavProps) {
  return (
    <header className="on-hero sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-[68px] max-w-6xl items-center gap-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
        <Link href="/board" className="mr-auto text-xl font-bold">
          Priora
        </Link>
        <NavLinks active={active} />
        <ThemeToggle />
        <span className="hidden max-w-40 truncate text-sm text-[var(--muted)] lg:inline">
          {userLabel}
        </span>
        <form
          action={async () => {
            'use server';
            await signOut({redirectTo: '/login'});
          }}
        >
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>
    </header>
  );
}
