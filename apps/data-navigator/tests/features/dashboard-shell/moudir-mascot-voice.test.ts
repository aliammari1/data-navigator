// @vitest-environment jsdom

import {
  type SpeechRecognitionConstructor,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionLike,
  useMascotDictation,
} from "@dn/desktop/ui";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

class FakeSpeechRecognition implements SpeechRecognitionLike {
  static instances: FakeSpeechRecognition[] = [];

  lang = "";
  interimResults = false;
  continuous = true;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null = null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null = null;
  onend: (() => void) | null = null;
  startCalls = 0;
  stopCalls = 0;

  constructor() {
    FakeSpeechRecognition.instances.push(this);
  }

  start(): void {
    this.startCalls += 1;
  }

  stop(): void {
    this.stopCalls += 1;
  }

  emitResult(transcript: string, isFinal: boolean): void {
    this.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: {
          isFinal,
          length: 1,
          0: { transcript },
        },
      },
    });
  }

  emitError(error: string, message?: string): void {
    this.onerror?.({ error, message });
  }

  emitEnd(): void {
    this.onend?.();
  }
}

const speechWindow = window as SpeechRecognitionWindow;
const originalSpeechRecognition = speechWindow.SpeechRecognition;
const originalWebkitSpeechRecognition = speechWindow.webkitSpeechRecognition;

afterEach(() => {
  FakeSpeechRecognition.instances = [];
  if (originalSpeechRecognition === undefined) {
    delete speechWindow.SpeechRecognition;
  } else {
    speechWindow.SpeechRecognition = originalSpeechRecognition;
  }
  if (originalWebkitSpeechRecognition === undefined) {
    delete speechWindow.webkitSpeechRecognition;
  } else {
    speechWindow.webkitSpeechRecognition = originalWebkitSpeechRecognition;
  }
});

describe("useMascotDictation", () => {
  test("reports supported: false when SpeechRecognition is absent", () => {
    delete speechWindow.SpeechRecognition;
    delete speechWindow.webkitSpeechRecognition;

    const onTranscript = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() => useMascotDictation({ onTranscript, onError }));

    expect(result.current.supported).toBe(false);
    expect(result.current.listening).toBe(false);
    expect(result.current.interimText).toBe("");

    act(() => {
      result.current.start();
    });

    expect(result.current.listening).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onTranscript).not.toHaveBeenCalled();
  });

  test("handles start, interim/final onresult, onend, and stop with a fake SpeechRecognition", () => {
    speechWindow.SpeechRecognition = FakeSpeechRecognition;

    const onTranscript = vi.fn();
    const onError = vi.fn();
    const { result, unmount } = renderHook(() =>
      useMascotDictation({ onTranscript, onError, lang: "fr-FR" }),
    );

    expect(result.current.supported).toBe(true);
    expect(result.current.listening).toBe(false);

    act(() => {
      result.current.start();
    });

    const instance = FakeSpeechRecognition.instances[0];
    expect(instance).toBeDefined();
    expect(instance?.lang).toBe("fr-FR");
    expect(instance?.interimResults).toBe(true);
    expect(instance?.continuous).toBe(false);
    expect(instance?.startCalls).toBe(1);
    expect(result.current.listening).toBe(true);

    act(() => {
      instance?.emitResult("  quel est le revenu ", false);
    });

    expect(result.current.interimText).toBe("quel est le revenu");
    expect(onTranscript).not.toHaveBeenCalled();

    act(() => {
      instance?.emitResult("  quel est le revenu net ?  ", true);
    });

    expect(onTranscript).toHaveBeenCalledWith("quel est le revenu net ?");
    expect(result.current.interimText).toBe("");

    act(() => {
      instance?.emitEnd();
    });

    expect(result.current.listening).toBe(false);

    act(() => {
      result.current.toggle();
    });

    const secondInstance = FakeSpeechRecognition.instances[1];
    expect(result.current.listening).toBe(true);
    expect(secondInstance?.startCalls).toBe(1);

    act(() => {
      result.current.stop();
    });

    expect(secondInstance?.stopCalls).toBe(1);
    expect(result.current.listening).toBe(false);

    act(() => {
      result.current.start();
    });

    const thirdInstance = FakeSpeechRecognition.instances[2];
    expect(result.current.listening).toBe(true);

    unmount();

    expect(thirdInstance?.stopCalls).toBe(1);
  });

  test("resets listening and forwards error message on recognition error", () => {
    speechWindow.webkitSpeechRecognition = FakeSpeechRecognition;

    const onTranscript = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() => useMascotDictation({ onTranscript, onError }));

    expect(result.current.supported).toBe(true);

    act(() => {
      result.current.start();
    });

    const instance = FakeSpeechRecognition.instances[0];
    expect(result.current.listening).toBe(true);

    act(() => {
      instance?.emitError("not-allowed", "Permission microphone refusée");
    });

    expect(result.current.listening).toBe(false);
    expect(result.current.interimText).toBe("");
    expect(onError).toHaveBeenCalledWith("Permission microphone refusée");
  });
});
