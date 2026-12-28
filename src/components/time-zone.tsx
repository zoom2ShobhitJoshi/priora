'use client';

import {createContext, useContext, useEffect, type ReactNode} from 'react';
import {detectTimeZoneAction} from '@/app/actions/account';
import {DEFAULT_TIME_ZONE} from '@/lib/time-zone';

const TimeZoneContext = createContext(DEFAULT_TIME_ZONE);

/** The time zone all dates are shown and entered in. */
export function useTimeZone(): string {
  return useContext(TimeZoneContext);
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function TimeZoneProvider({
  saved,
  children,
}: {
  saved: string | null;
  children: ReactNode;
}) {
  useEffect(() => {
    if (saved === null) {
      // Without a connection, the next page tries again.
      detectTimeZoneAction(deviceTimeZone()).catch(() => {});
    }
  }, [saved]);

  return (
    <TimeZoneContext.Provider value={saved ?? DEFAULT_TIME_ZONE}>
      {children}
    </TimeZoneContext.Provider>
  );
}
