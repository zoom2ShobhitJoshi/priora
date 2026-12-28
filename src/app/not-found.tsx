import type {Metadata} from 'next';
import Link from 'next/link';
import {Logo} from '@/components/logo';

export const metadata: Metadata = {title: 'Page not found'};

export default function NotFoundPage() {
  return (
    <main className="on-hero flex min-h-dvh flex-col items-center justify-center px-5 text-center">
      <Logo />
      <h1 className="mt-6 text-4xl">There is no page here</h1>
      <p className="mt-3 max-w-sm text-[var(--ink-soft)]">
        The address may be mistyped, or the page has moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-[var(--button)] px-6 text-sm font-semibold whitespace-nowrap text-[var(--on-button)] hover:opacity-90"
      >
        Open Priora
      </Link>
    </main>
  );
}
