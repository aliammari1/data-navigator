"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Single recognition hypothesis returned by the Web Speech API. */
export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

/** Single recognition result segment (interim or final). */
export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

/** Collection of recognition results exposed on a result event. */
export interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike | undefined;
}

/** Minimal Web Speech API result event surface used by dictation. */
export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

/** Minimal Web Speech API error event surface used by dictation. */
export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

/** Minimal Web Speech API recognition instance contract. */
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?: () => void;
}

/** Constructor signature for browser SpeechRecognition implementations. */
export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

/** Options accepted by {@link useMascotDictation}. */
export interface UseMascotDictationOptions {
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
  lang?: string;
}

/** State and controls returned by {@link useMascotDictation}. */
export interface UseMascotDictationResult {
  supported: boolean;
  listening: boolean;
  interimText: string;
  start: () => void;
  stop: () => void;
  toggle: () => void;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const speechWindow = window as SpeechRecognitionWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

/**
 * Browser Web Speech API dictation hook for Moudir.
 * Detects support on mount, streams interim text, emits trimmed final transcripts,
 * and cleans up active recognition sessions on stop or unmount.
 */
export function useMascotDictation(options: UseMascotDictationOptions): UseMascotDictationResult {
  const { onTranscript, onError, lang = "fr-FR" } = options;

  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState("");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    setSupported(getSpeechRecognitionConstructor() !== null);
  }, []);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    listeningRef.current = false;
    setListening(false);
    setInterimText("");

    if (!recognition) {
      return;
    }

    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;

    try {
      recognition.stop();
    } catch {
      // Ignore stop errors when recognition has already ended.
    }
  }, []);

  const start = useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      onErrorRef.current?.("La dictée vocale n'est pas disponible sur ce navigateur.");
      return;
    }

    if (listeningRef.current) {
      return;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const interimParts: string[] = [];
      const finalParts: string[] = [];

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result?.[0]?.transcript ?? "";
        if (!transcript) {
          continue;
        }
        if (result?.isFinal) {
          finalParts.push(transcript);
        } else {
          interimParts.push(transcript);
        }
      }

      if (finalParts.length > 0) {
        const finalText = finalParts.join("").trim();
        setInterimText("");
        if (finalText.length > 0) {
          onTranscriptRef.current(finalText);
        }
        return;
      }

      setInterimText(interimParts.join("").trim());
    };

    recognition.onerror = (event) => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      listeningRef.current = false;
      setListening(false);
      setInterimText("");
      onErrorRef.current?.(event.message || event.error);
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      listeningRef.current = false;
      setListening(false);
      setInterimText("");
    };

    recognitionRef.current = recognition;
    listeningRef.current = true;
    setListening(true);
    setInterimText("");

    try {
      recognition.start();
    } catch (error) {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      listeningRef.current = false;
      setListening(false);
      setInterimText("");
      const message = error instanceof Error ? error.message : "Impossible de démarrer la dictée.";
      onErrorRef.current?.(message);
    }
  }, [lang]);

  const toggle = useCallback(() => {
    if (listeningRef.current) {
      stop();
    } else {
      start();
    }
  }, [start, stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    supported,
    listening,
    interimText,
    start,
    stop,
    toggle,
  };
}
