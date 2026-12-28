'use client';

import {useEffect} from 'react';
import {Button} from '@/components/ui/button';
import {reportError} from '@/lib/report-error';

/** The home screen app has no reload button, so a failed page offers one. */
export default function ErrorPage({error}: {error: unknown}) {
  useEffect(() => reportError(error), [error]);

  return (
    <main className="on-hero flex min-h-dvh flex-col items-center justify-center px-5 text-center">
      <h1 className="text-4xl">That did not load</h1>
      <p className="mt-3 max-w-sm text-[var(--ink-soft)]">
        Check your internet connection, then try again.
      </p>
      <Button
        type="button"
        size="lg"
        className="mt-6"
        onClick={() => window.location.reload()}
      >
        Try again
      </Button>
    </main>
  );
}
