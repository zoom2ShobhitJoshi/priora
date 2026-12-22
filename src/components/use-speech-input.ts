'use client';

import {useEffect, useRef, useState} from 'react';
import {
  splitSpeechCommand,
  type SpeechCommand,
} from '@/lib/agent/dictate';
import {recordSpeechFailureAction} from '@/app/actions/speech-failure';
import {useAutoClear} from '@/components/use-auto-clear';
import {
  SPEECH_RETRY_LIMIT,
  SPEECH_TIMES,
  speechDevice,
  speechFailureMessage,
  speechFailureReason,
  speechListensContinuously,
  type SpeechDevice,
  type SpeechFailureReason,
  type SpeechScreen,
} from '@/lib/agent/speech-capture';
import {messageMs} from '@/lib/message-time';

type SpeechHandlers = {
  screen: SpeechScreen;
  onFinal: (text: string) => void;
  onPartial?: (text: string) => void;
  onCommand?: (command: SpeechCommand, text: string) => void;
};

type SpeechResult = {
  readonly isFinal: boolean;
  readonly 0: {transcript: string};
};

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: {results: ArrayLike<SpeechResult>}) => void) | null;
  onerror: ((event: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechCtor = new () => SpeechRec;

export function useSpeechInput(handlers: SpeechHandlers) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAutoClear(error, error ? messageMs(error) : null, () => setError(null));
  const recognitionRef = useRef<SpeechRec | null>(null);
  const heardRef = useRef('');
  const committedRef = useRef('');
  const emitOnEndRef = useRef(true);
  const keepAliveRef = useRef(false);
  const quietTimerRef = useRef<number | null>(null);
  const commandRef = useRef<SpeechCommand | null>(null);
  const retriesRef = useRef(0);
  const startTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const longestTimerRef = useRef<number | null>(null);
  /** The last thing the browser reported, for when the retries run out. */
  const lastCodeRef = useRef<string | undefined>(undefined);
  const micProblemRef = useRef<string | null>(null);
  const langRef = useRef('en-IN');
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    return () => {
      keepAliveRef.current = false;
      emitOnEndRef.current = false;
      for (const timer of [
        quietTimerRef,
        startTimerRef,
        silenceTimerRef,
        longestTimerRef,
      ]) {
        clearTimer(timer);
      }
      recognitionRef.current?.stop();
    };
  }, []);

  function finish() {
    setListening(false);
    if (!emitOnEndRef.current) {
      return;
    }
    emitOnEndRef.current = false;
    const text = heardRef.current.trim();
    const command = commandRef.current;
    commandRef.current = null;
    if (text) {
      handlersRef.current.onFinal(text);
    }
    if (command) {
      handlersRef.current.onCommand?.(command, text);
    }
  }

  function clearTimers() {
    clearTimer(quietTimerRef);
    clearTimer(startTimerRef);
    clearTimer(silenceTimerRef);
    clearTimer(longestTimerRef);
  }

  /** Counts from the first time the microphone opens, not from each restart. */
  function microphoneOpened() {
    clearTimer(startTimerRef);
    if (!keepAliveRef.current || longestTimerRef.current) {
      return;
    }
    longestTimerRef.current = window.setTimeout(
      () => fail('too-long'),
      SPEECH_TIMES.longestMs,
    );
    if (!heardRef.current.trim()) {
      silenceTimerRef.current = window.setTimeout(
        () => fail('nothing-heard'),
        SPEECH_TIMES.silenceMs,
      );
    }
  }

  // Voice must keep working even when the failure cannot be saved.
  function record(reason: SpeechFailureReason, note?: string) {
    void recordSpeechFailureAction({
      reason,
      screen: handlersRef.current.screen,
      detail: [note, lastCodeRef.current, micProblemRef.current]
        .filter(Boolean)
        .join(', '),
      homeScreen: currentDevice().homeScreen,
    }).catch(() => {});
  }

  function fail(reason: SpeechFailureReason) {
    clearTimers();
    keepAliveRef.current = false;
    emitOnEndRef.current = false;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.stop();
    setListening(false);
    setError(speechFailureMessage(reason, currentDevice()));
    record(reason);
  }

  function armQuietFinish() {
    clearTimer(silenceTimerRef);
    clearTimer(quietTimerRef);
    quietTimerRef.current = window.setTimeout(() => {
      quietTimerRef.current = null;
      if (keepAliveRef.current && heardRef.current.trim()) {
        stop();
      }
    }, SPEECH_TIMES.pauseMs);
  }

  function stop(options?: {discard?: boolean}) {
    clearTimers();
    keepAliveRef.current = false;
    if (options?.discard) {
      emitOnEndRef.current = false;
    }
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.stop();
      return;
    }
    finish();
  }

  function startSession() {
    const Ctor = speechCtor();
    if (!Ctor) {
      return;
    }
    const recognition = new Ctor();
    recognition.lang = langRef.current;
    recognition.interimResults = true;
    recognition.continuous = speechListensContinuously(coarsePointer());
    recognition.onstart = microphoneOpened;
    recognition.onresult = (event) => {
      // Words that arrive after a take was given up on are not used.
      if (recognitionRef.current !== recognition) {
        return;
      }
      microphoneOpened();
      lastCodeRef.current = undefined;
      retriesRef.current = 0;
      let sessionText = '';
      let lastFinal = false;
      for (let index = 0; index < event.results.length; index += 1) {
        sessionText += event.results[index][0].transcript;
        lastFinal = event.results[index].isFinal;
      }
      const combined = [committedRef.current, sessionText.trim()]
        .filter(Boolean)
        .join(' ');
      const spoken = splitSpeechCommand(combined);
      heardRef.current = spoken.command ? spoken.body : combined;
      handlersRef.current.onPartial?.(heardRef.current);
      if (spoken.command && lastFinal) {
        clearTimers();
        commandRef.current = spoken.command;
        heardRef.current = spoken.body;
        keepAliveRef.current = false;
        recognition.stop();
      } else if (heardRef.current.trim()) {
        armQuietFinish();
      }
    };
    recognition.onerror = (event) => {
      if (!keepAliveRef.current) {
        return;
      }
      lastCodeRef.current = event.error;
      if (event.error === 'language-not-supported') {
        langRef.current = 'en-US';
        return;
      }
      const reason = speechFailureReason(event.error);
      if (reason) {
        fail(reason);
      }
    };
    recognition.onend = () => {
      // A take that already failed must not touch the next one.
      if (recognitionRef.current !== recognition) {
        return;
      }
      committedRef.current = heardRef.current.trim();
      recognitionRef.current = null;
      if (keepAliveRef.current) {
        scheduleRestart();
        return;
      }
      finish();
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      lastCodeRef.current = error instanceof Error ? error.name : 'start-failed';
      scheduleRestart();
    }
  }

  function scheduleRestart() {
    if (!keepAliveRef.current) {
      return;
    }
    // Silence is ended by its own timer, however often the browser gives up.
    if (lastCodeRef.current !== 'no-speech') {
      if (retriesRef.current >= SPEECH_RETRY_LIMIT) {
        fail('stopped');
        return;
      }
      retriesRef.current += 1;
    }
    window.setTimeout(() => {
      if (keepAliveRef.current && !recognitionRef.current) {
        startSession();
      }
    }, 400);
  }

  async function start() {
    if (listening) {
      return;
    }
    emitOnEndRef.current = true;
    keepAliveRef.current = true;
    heardRef.current = '';
    committedRef.current = '';
    commandRef.current = null;
    retriesRef.current = 0;
    lastCodeRef.current = undefined;
    micProblemRef.current = null;
    clearTimers();
    if (!speechCtor()) {
      fail('unsupported');
      return;
    }
    handlersRef.current.onPartial?.('');
    setError(null);
    setListening(true);
    startTimerRef.current = window.setTimeout(
      () => fail('did-not-start'),
      SPEECH_TIMES.startMs,
    );
    if (coarsePointer() && !currentDevice().iphone) {
      const mic = await primeMicrophone();
      if (!keepAliveRef.current || recognitionRef.current) {
        return;
      }
      micProblemRef.current = mic;
      if (mic === 'NotAllowedError' || mic === 'SecurityError') {
        fail('blocked');
        return;
      }
    }
    startSession();
  }

  function toggle() {
    if (listening) {
      if (!heardRef.current.trim()) {
        record('nothing-heard', 'stopped by hand');
      }
      stop();
      return;
    }
    void start();
  }

  return {listening, error, toggle, stop};
}

function clearTimer(timer: {current: number | null}) {
  if (timer.current) {
    window.clearTimeout(timer.current);
    timer.current = null;
  }
}

function coarsePointer(): boolean {
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}

function currentDevice(): SpeechDevice {
  return speechDevice({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    touchPoints: navigator.maxTouchPoints,
    homeScreen:
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & {standalone?: boolean}).standalone === true,
  });
}

/** Asks for the microphone first, so Android shows its prompt. Null when fine. */
async function primeMicrophone(): Promise<string | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'no-getUserMedia';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true});
    for (const track of stream.getTracks()) {
      track.stop();
    }
    return null;
  } catch (error) {
    return error instanceof DOMException ? error.name : 'unknown';
  }
}

function speechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const host = window as Window & {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}
