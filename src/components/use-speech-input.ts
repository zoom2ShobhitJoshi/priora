'use client';

import {useEffect, useRef, useState} from 'react';
import {
  splitSpeechCommand,
  type SpeechCommand,
} from '@/lib/agent/dictate';

type SpeechHandlers = {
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
  onresult: ((event: {results: ArrayLike<SpeechResult>}) => void) | null;
  onerror: ((event: {error?: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechCtor = new () => SpeechRec;

export function useSpeechInput(handlers: SpeechHandlers) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRec | null>(null);
  const heardRef = useRef('');
  const committedRef = useRef('');
  const emitOnEndRef = useRef(true);
  const keepAliveRef = useRef(false);
  const quietTimerRef = useRef<number | null>(null);
  const commandRef = useRef<SpeechCommand | null>(null);
  const retriesRef = useRef(0);
  const langRef = useRef('en-IN');
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    setSupported(speechCtor() !== null);
    return () => {
      keepAliveRef.current = false;
      emitOnEndRef.current = false;
      if (quietTimerRef.current) {
        window.clearTimeout(quietTimerRef.current);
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

  function clearQuietTimer() {
    if (quietTimerRef.current) {
      window.clearTimeout(quietTimerRef.current);
      quietTimerRef.current = null;
    }
  }

  function armQuietFinish() {
    clearQuietTimer();
    quietTimerRef.current = window.setTimeout(() => {
      quietTimerRef.current = null;
      if (keepAliveRef.current && heardRef.current.trim()) {
        stop();
      }
    }, 2000);
  }

  function stop(options?: {discard?: boolean}) {
    clearQuietTimer();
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
    recognition.continuous = true;
    let failed = false;
    recognition.onresult = (event) => {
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
        clearQuietTimer();
        commandRef.current = spoken.command;
        heardRef.current = spoken.body;
        keepAliveRef.current = false;
        recognition.stop();
      } else if (heardRef.current.trim()) {
        armQuietFinish();
      }
    };
    recognition.onerror = (event) => {
      const code = event.error;
      if (code === 'aborted' || code === 'no-speech') {
        return;
      }
      if (code === 'language-not-supported') {
        langRef.current = 'en-US';
        return;
      }
      if (
        code === 'not-allowed' ||
        code === 'audio-capture' ||
        code === 'service-not-allowed'
      ) {
        failed = true;
        keepAliveRef.current = false;
        setError(
          code === 'not-allowed'
            ? 'Allow the microphone for this site, then tap Talk again.'
            : 'Microphone is unavailable. Type the task instead.',
        );
      }
    };
    recognition.onend = () => {
      committedRef.current = heardRef.current.trim();
      recognitionRef.current = null;
      if (keepAliveRef.current && !failed) {
        scheduleRestart();
        return;
      }
      if (failed) {
        setListening(false);
        return;
      }
      finish();
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      scheduleRestart();
    }
  }

  function scheduleRestart() {
    if (!keepAliveRef.current) {
      return;
    }
    if (retriesRef.current >= 5) {
      keepAliveRef.current = false;
      setListening(false);
      setError('Microphone is unavailable. Type the task instead.');
      return;
    }
    retriesRef.current += 1;
    window.setTimeout(() => {
      if (keepAliveRef.current && !recognitionRef.current) {
        startSession();
      }
    }, 400);
  }

  function start() {
    if (listening) {
      return;
    }
    emitOnEndRef.current = true;
    keepAliveRef.current = true;
    heardRef.current = '';
    committedRef.current = '';
    commandRef.current = null;
    retriesRef.current = 0;
    clearQuietTimer();
    handlersRef.current.onPartial?.('');
    setError(null);
    setListening(true);
    startSession();
  }

  function toggle() {
    if (listening) {
      stop();
      return;
    }
    start();
  }

  return {supported, listening, error, toggle, stop};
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
