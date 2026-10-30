"use client";

import type { Dispatch, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

interface UseControllableStateOptions<T> {
  prop?: T;
  defaultProp: T;
  onChange?: (value: T) => void;
}

export function useControllableState<T>({
  prop,
  defaultProp,
  onChange,
}: UseControllableStateOptions<T>): [T, Dispatch<SetStateAction<T>>] {
  const [uncontrolledValue, setUncontrolledValue] = useState<T>(defaultProp);

  const isControlled = prop !== undefined;
  const value = isControlled ? prop : uncontrolledValue;

  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const previousValueRef = useRef(uncontrolledValue);

  useEffect(() => {
    if (Object.is(previousValueRef.current, uncontrolledValue)) {
      return;
    }

    previousValueRef.current = uncontrolledValue;
    onChangeRef.current?.(uncontrolledValue);
  }, [uncontrolledValue]);

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (nextValue) => {
      if (!isControlled) {
        setUncontrolledValue(nextValue);
        return;
      }

      const resolvedValue =
        typeof nextValue === "function" ? (nextValue as (previous: T) => T)(prop as T) : nextValue;

      if (!Object.is(resolvedValue, prop)) {
        onChangeRef.current?.(resolvedValue);
      }
    },
    [isControlled, prop],
  );

  return [value, setValue];
}
