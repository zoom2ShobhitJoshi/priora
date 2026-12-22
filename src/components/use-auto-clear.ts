'use client';

import {useEffect, useEffectEvent, useState} from 'react';

/**
 * Clears a message by itself. Null keeps it on screen. Spread the result on
 * the message, so that reaching for its button stops the clock.
 */
export function useAutoClear(
  message: unknown,
  ms: number | null,
  onClear: () => void,
) {
  // Held by message, so a hold cannot outlive the message it was for.
  const [heldMessage, setHeldMessage] = useState<unknown>(null);
  const held = message !== null && heldMessage === message;
  const clear = useEffectEvent(onClear);

  useEffect(() => {
    if (message === null || ms === null || held) {
      return;
    }
    const id = window.setTimeout(() => clear(), ms);
    return () => window.clearTimeout(id);
  }, [message, ms, held]);

  const hold = () => setHeldMessage(() => message);
  const release = () => setHeldMessage(null);
  return {
    onPointerEnter: hold,
    onPointerLeave: release,
    onFocus: hold,
    onBlur: release,
  };
}
