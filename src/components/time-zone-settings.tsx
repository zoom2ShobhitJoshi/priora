'use client';

import {useState} from 'react';
import {setTimeZoneAction} from '@/app/actions/account';
import {useTimeZone} from '@/components/time-zone';
import {Select} from '@/components/ui/select';

const FAILED = 'Not changed. Check your connection and try again.';

function groups(options: string[]): [string, string[]][] {
  const byRegion = new Map<string, string[]>();
  for (const name of options) {
    const region = name.includes('/') ? name.split('/')[0] : 'Other';
    byRegion.set(region, [...(byRegion.get(region) ?? []), name]);
  }
  return [...byRegion];
}

function placeName(name: string): string {
  return name.split('/').slice(1).join(', ').replaceAll('_', ' ') || name;
}

export function TimeZoneSettings({options}: {options: string[]}) {
  const zone = useTimeZone();
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  async function change(next: string) {
    setPicked(next);
    setMessage('');
    try {
      await setTimeZoneAction(next);
      setMessage('Saved. All dates now use this time zone.');
    } catch {
      setMessage(FAILED);
    } finally {
      setPicked(null);
    }
  }

  return (
    <div>
      <label className="block max-w-sm space-y-2 text-sm text-[var(--muted)]">
        <span className="block">Time zone</span>
        <Select
          value={picked ?? zone}
          disabled={picked !== null}
          aria-describedby="time-zone-message"
          onChange={(event) => void change(event.target.value)}
        >
          {groups(options).map(([region, names]) => (
            <optgroup key={region} label={region}>
              {names.map((name) => (
                <option key={name} value={name}>
                  {placeName(name)}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </label>
      {/* Its line is always kept free, so a message moves nothing. */}
      <p
        id="time-zone-message"
        role={message === FAILED ? 'alert' : 'status'}
        className={`mt-2 min-h-5 text-sm ${
          message === FAILED ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
        }`}
      >
        {message}
      </p>
    </div>
  );
}
