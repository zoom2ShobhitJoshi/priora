import type {Instrumentation} from 'next';

/** Next.js calls this for every fault on the server that nothing caught. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  // The sign-in check runs where the database cannot be reached.
  if (process.env.NEXT_RUNTIME !== 'nodejs') {
    return;
  }
  // Somebody whose sign-in ran out. Nothing is broken.
  if (error instanceof Error && error.message === 'UNAUTHORIZED') {
    return;
  }
  const {describeError, recordError} = await import('@/lib/error-reports');
  await recordError(
    describeError(error, 'server', context.routePath || request.path),
  );
};
