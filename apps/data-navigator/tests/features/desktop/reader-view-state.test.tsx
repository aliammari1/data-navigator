// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReaderHistory, useStoredReaderView } from "@/features/desktop/lib/reader-view-state";

describe("reader view state", () => {
  beforeEach(() => window.localStorage.clear());

  it("restores a saved view for the same file", () => {
    const first = renderHook(() => useStoredReaderView("pptx:file-1", { page: 0, zoom: 100 }));
    act(() => first.result.current[1]({ page: 7, zoom: 125 }));
    first.unmount();

    const reopened = renderHook(() => useStoredReaderView("pptx:file-1", { page: 0, zoom: 100 }));
    expect(reopened.result.current[0]).toEqual({ page: 7, zoom: 125 });
    reopened.unmount();
  });

  it("keeps each file's view separate and recovers from bad storage", () => {
    window.localStorage.setItem("office-view:docx:broken", "{");
    const broken = renderHook(() => useStoredReaderView("docx:broken", { page: 0 }));
    expect(broken.result.current[0]).toEqual({ page: 0 });
    broken.unmount();

    const other = renderHook(() => useStoredReaderView("pptx:file-2", { page: 0 }));
    expect(other.result.current[0]).toEqual({ page: 0 });
    other.unmount();
  });

  it("updates view when key prop dynamically changes", () => {
    const { result, rerender } = renderHook(({ key }) => useStoredReaderView(key, { page: 0 }), {
      initialProps: { key: "doc-1" },
    });
    expect(result.current[0]).toEqual({ page: 0 });

    act(() => result.current[1]({ page: 4 }));
    expect(result.current[0]).toEqual({ page: 4 });

    rerender({ key: "doc-2" });
    expect(result.current[0]).toEqual({ page: 0 });
  });

  it("fills new preference fields when reading an older saved view", () => {
    window.localStorage.setItem("office-view:pptx:older", JSON.stringify({ page: 3 }));
    const { result } = renderHook(() =>
      useStoredReaderView("pptx:older", { page: 0, zoom: 100, focused: false }),
    );
    expect(result.current[0]).toEqual({ page: 3, zoom: 100, focused: false });
  });

  it("navigates back and forward through visited locations", () => {
    const onNavigate = vi.fn();
    const { result, rerender } = renderHook(
      ({ location }) => useReaderHistory("file-1", location, onNavigate),
      { initialProps: { location: 1 } },
    );
    rerender({ location: 2 });
    rerender({ location: 5 });
    expect(result.current.canBack).toBe(true);
    act(() => result.current.back());
    expect(onNavigate).toHaveBeenLastCalledWith(2);
    rerender({ location: 2 });
    expect(result.current.canForward).toBe(true);
    act(() => result.current.forward());
    expect(onNavigate).toHaveBeenLastCalledWith(5);
  });

  it("handles key switches and duplicate location updates in useReaderHistory", () => {
    const onNavigate = vi.fn();
    const { result, rerender } = renderHook(
      ({ key, location }) => useReaderHistory(key, location, onNavigate),
      { initialProps: { key: "file-A", location: 1 } },
    );

    rerender({ key: "file-A", location: 1 });
    expect(result.current.canBack).toBe(false);

    rerender({ key: "file-B", location: 10 });
    expect(result.current.canBack).toBe(false);
  });
});
