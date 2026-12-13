import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

class MockResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

Object.defineProperty(window, "ResizeObserver", { writable: true, value: MockResizeObserver });

afterEach(() => {
  cleanup();
});
