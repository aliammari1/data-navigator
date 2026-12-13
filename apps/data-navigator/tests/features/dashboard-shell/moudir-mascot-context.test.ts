// @vitest-environment jsdom

import {
  type AutoTuckOptions,
  getPageSuggestions,
  getPageSummaryPrompt,
  useAutoTuck,
} from "@dn/desktop/ui";
import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

describe("getPageSuggestions", () => {
  test("returns tailored French suggestions for each dashboard route", () => {
    expect(getPageSuggestions("/dashboard/revenue").map((s) => s.label)).toEqual([
      "Expliquer les écarts de revenu",
      "Comparer Revenu vs Non-Revenu",
    ]);
    expect(getPageSuggestions("/dashboard/revenue/details").map((s) => s.label)).toEqual([
      "Expliquer les écarts de revenu",
      "Comparer Revenu vs Non-Revenu",
    ]);
    expect(getPageSuggestions("/dashboard/channels").map((s) => s.label)).toEqual([
      "Quels canaux performent le mieux ?",
      "Identifier les canaux en baisse",
    ]);
    expect(getPageSuggestions("/dashboard/analytics").map((s) => s.label)).toEqual([
      "Quelles sont les principales erreurs ?",
      "Repérer les anomalies par opérateur",
    ]);
    expect(getPageSuggestions("/dashboard/data").map((s) => s.label)).toEqual([
      "Vérifier la qualité des données",
      "Résumer les colonnes et volumes",
    ]);
    expect(getPageSuggestions("/dashboard/period").map((s) => s.label)).toEqual([
      "Comparer cette période à la précédente",
      "Identifier les heures de pointe",
    ]);
    expect(getPageSuggestions("/dashboard/upload").map((s) => s.label)).toEqual([
      "Analyser le dernier jeu de données",
      "Vérifier la compatibilité des colonnes",
    ]);
    expect(getPageSuggestions("/dashboard/catalog").map((s) => s.label)).toEqual([
      "Analyser le dernier jeu de données",
      "Vérifier la compatibilité des colonnes",
    ]);
  });

  test("matches real telecom-report routes for revenue, canals, and grid", () => {
    expect(getPageSuggestions("/dashboard/telecom-report/revenue")).toEqual(
      getPageSuggestions("/dashboard/revenue"),
    );
    expect(getPageSuggestions("/dashboard/telecom-report/canals")).toEqual(
      getPageSuggestions("/dashboard/channels"),
    );
    expect(getPageSuggestions("/dashboard/telecom-report/grid")).toEqual(
      getPageSuggestions("/dashboard/data"),
    );
    expect(getPageSummaryPrompt("/dashboard/telecom-report/revenue")).toBe(
      getPageSummaryPrompt("/dashboard/revenue"),
    );
    expect(getPageSummaryPrompt("/dashboard/telecom-report/canals")).toBe(
      getPageSummaryPrompt("/dashboard/channels"),
    );
    expect(getPageSummaryPrompt("/dashboard/telecom-report/grid")).toBe(
      getPageSummaryPrompt("/dashboard/data"),
    );
  });

  test("returns default daily summary suggestions for root, moudir, or null pathnames", () => {
    const defaultSuggestions = getPageSuggestions(null);
    expect(defaultSuggestions).toEqual([
      {
        label: "Résumer la journée pour moi",
        prompt:
          "Fais-moi un résumé simple de la journée : volume, montant réussi et taux de réussite, avec les points marquants.",
      },
      {
        label: "Identifier les anomalies du jour",
        prompt:
          "Identifie les anomalies du jour sur le volume, les échecs et les montants, et propose les vérifications prioritaires.",
      },
    ]);
    expect(getPageSuggestions("/dashboard")).toEqual(defaultSuggestions);
    expect(getPageSuggestions("/dashboard/moudir")).toEqual(defaultSuggestions);
  });
});

describe("getPageSummaryPrompt", () => {
  test("returns a distinct French summary prompt per specialized route and falls back to default", () => {
    const routes = [
      "/dashboard/revenue",
      "/dashboard/channels",
      "/dashboard/analytics",
      "/dashboard/data",
      "/dashboard/period",
      "/dashboard/upload",
    ];
    const prompts = routes.map((route) => getPageSummaryPrompt(route));
    expect(new Set(prompts).size).toBe(routes.length);
    expect(getPageSummaryPrompt("/dashboard/catalog")).toBe(
      getPageSummaryPrompt("/dashboard/upload"),
    );

    const fallback = getPageSummaryPrompt(null);
    expect(getPageSummaryPrompt("/dashboard")).toBe(fallback);
    expect(getPageSummaryPrompt("/dashboard/moudir")).toBe(fallback);
    expect(prompts).not.toContain(fallback);
  });
});

describe("useAutoTuck", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  test("tucks when focusing an input and untucks on blur", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);

    const { result } = renderHook(() =>
      useAutoTuck({
        enabled: true,
        hovered: false,
        open: false,
        dragging: false,
        pathname: "/dashboard",
      }),
    );

    expect(result.current).toBe(false);

    act(() => {
      input.focus();
      fireEvent.focusIn(input);
    });
    expect(result.current).toBe(true);

    act(() => {
      input.blur();
      fireEvent.focusOut(input);
    });
    expect(result.current).toBe(false);
  });

  test("hover, open, dragging, and disabled states override tucking", () => {
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);

    const { result, rerender } = renderHook((props: AutoTuckOptions) => useAutoTuck(props), {
      initialProps: {
        enabled: true,
        hovered: false,
        open: false,
        dragging: false,
        pathname: "/dashboard",
      },
    });

    act(() => {
      textarea.focus();
      fireEvent.focusIn(textarea);
    });
    expect(result.current).toBe(true);

    rerender({
      enabled: true,
      hovered: true,
      open: false,
      dragging: false,
      pathname: "/dashboard",
    });
    expect(result.current).toBe(false);

    rerender({
      enabled: true,
      hovered: false,
      open: true,
      dragging: false,
      pathname: "/dashboard",
    });
    expect(result.current).toBe(false);

    rerender({
      enabled: true,
      hovered: false,
      open: false,
      dragging: true,
      pathname: "/dashboard",
    });
    expect(result.current).toBe(false);

    rerender({
      enabled: false,
      hovered: false,
      open: false,
      dragging: false,
      pathname: "/dashboard",
    });
    expect(result.current).toBe(false);
  });

  test("tucks while scrolling #main-content on dense data routes and untucks after idle delay", () => {
    vi.useFakeTimers();
    const main = document.createElement("main");
    main.id = "main-content";
    document.body.appendChild(main);

    const { result, rerender } = renderHook((props: AutoTuckOptions) => useAutoTuck(props), {
      initialProps: {
        enabled: true,
        hovered: false,
        open: false,
        dragging: false,
        pathname: "/dashboard/data",
      },
    });

    expect(result.current).toBe(false);

    act(() => {
      fireEvent.scroll(main);
    });
    expect(result.current).toBe(true);

    act(() => {
      vi.advanceTimersByTime(2200);
    });
    expect(result.current).toBe(false);

    rerender({
      enabled: true,
      hovered: false,
      open: false,
      dragging: false,
      pathname: "/dashboard/moudir",
    });

    act(() => {
      fireEvent.scroll(main);
    });
    expect(result.current).toBe(false);
  });
});
